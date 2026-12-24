import { AppError, fail, ok } from "@/lib/api";
import { closeBillSchema } from "@/lib/contracts";
import { calculateBillTotals } from "@/lib/money";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }
    const body = await req.json();
    const parsed = closeBillSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid payment/close payload.",
        400
      );
    }

    const prisma = getPrisma();
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });
    if (!restaurant)
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);

    const result = await withPgTenantContext(restaurantId, async (tx) => {
      const bill = await tx.bill.findUnique({
        where: {
          restaurantId_diningGroupId: {
            restaurantId,
            diningGroupId: parsed.data.diningGroupId,
          },
        },
      });
      if (!bill) {
        throw new AppError(
          "NOT_FOUND",
          "Bill not found for dining group.",
          404
        );
      }

      if (
        bill.status === "PAID_CLOSED" &&
        bill.closeIdempotencyKey === parsed.data.idempotencyKey
      ) {
        return {
          replayed: true,
          bill: {
            id: bill.id,
            invoiceNumber: bill.invoiceNumber,
            grandTotalPaise: Number(bill.grandTotalPaise),
          },
        };
      }
      if (bill.status === "PAID_CLOSED") {
        throw new AppError(
          "IDEMPOTENCY_CONFLICT",
          "This bill is already closed.",
          409
        );
      }

      const [orders, settings, paidCount] = await Promise.all([
        tx.order.findMany({
          where: {
            restaurantId,
            diningGroupId: parsed.data.diningGroupId,
            status: { not: "CANCELLED" },
          },
        }),
        tx.restaurantSetting.findMany({ where: { restaurantId } }),
        tx.bill.count({ where: { restaurantId, status: "PAID_CLOSED" } }),
      ]);
      const kv = new Map(settings.map((s) => [s.key, s.value]));

      const subtotalPaise = orders.reduce(
        (s, o) => s + Number(o.subtotalPaise),
        0
      );
      const taxTotalPaise = orders.reduce(
        (s, o) => s + Number(o.taxTotalPaise),
        0
      );
      const computed = calculateBillTotals({
        subtotalPaise,
        taxTotalPaise,
        serviceChargeEnabled: Boolean(
          kv.get("billing.service_charge_enabled") ?? false
        ),
        serviceChargeBps: Number(kv.get("billing.service_charge_bps") ?? 0),
        roundToNearestRupee: kv.get("billing.round_to_nearest_rupee") !== false,
      });

      const prefix = restaurant.slug.slice(0, 3).toUpperCase();
      const invoiceNumber = `${prefix}-${new Date().getFullYear()}-${String(
        paidCount + 1
      ).padStart(4, "0")}`;
      const now = new Date();

      const updatedBill = await tx.bill.update({
        where: { restaurantId_id: { restaurantId, id: bill.id } },
        data: {
          invoiceNumber,
          status: "PAID_CLOSED",
          subtotalPaise: BigInt(computed.subtotalPaise),
          cgstPaise: BigInt(computed.cgstPaise),
          sgstPaise: BigInt(computed.sgstPaise),
          serviceChargePaise: BigInt(computed.serviceChargePaise),
          roundOffPaise: computed.roundOffPaise,
          grandTotalPaise: BigInt(computed.grandTotalPaise),
          gstinSnapshot: String(
            kv.get("restaurant.gstin") ?? "00AAAAA0000A1Z0"
          ),
          closeIdempotencyKey: parsed.data.idempotencyKey,
          closedBy: staff.userId,
          closedAt: now,
        },
      });

      await tx.payment.create({
        data: {
          restaurantId,
          billId: bill.id,
          idempotencyKey: parsed.data.idempotencyKey,
          method: parsed.data.paymentMethod,
          amountPaise: BigInt(parsed.data.amountPaise),
          reference: parsed.data.reference,
          recordedBy: staff.userId,
        },
      });

      // Close group + terminate all guest sessions in this group immediately
      const group = await tx.diningGroup.update({
        where: {
          restaurantId_id: { restaurantId, id: parsed.data.diningGroupId },
        },
        data: { status: "CLOSED", closedAt: now },
      });

      await tx.guestSession.updateMany({
        where: { restaurantId, diningGroupId: group.id },
        data: { isActive: false },
      });

      // Free table ONLY when every DiningGroup in its open Visit is CLOSED
      const remainingOpen = await tx.diningGroup.count({
        where: { restaurantId, visitId: group.visitId, status: "OPEN" },
      });
      if (remainingOpen === 0) {
        await tx.visit.update({
          where: { restaurantId_id: { restaurantId, id: group.visitId } },
          data: { status: "CLOSED", closedAt: now },
        });
      }

      await tx.outboxEvent.create({
        data: {
          restaurantId,
          eventType: "bill.closed",
          payload: { billId: updatedBill.id, diningGroupId: group.id },
        },
      });

      return {
        replayed: false,
        bill: {
          id: updatedBill.id,
          invoiceNumber: updatedBill.invoiceNumber,
          grandTotalPaise: Number(updatedBill.grandTotalPaise),
        },
      };
    });

    if (!result.replayed) {
      await prisma.auditLog.create({
        data: {
          restaurantId,
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "BILL_PAID_CLOSED",
          entityType: "bill",
          entityId: result.bill.id,
          oldValue: { status: "OPEN" },
          newValue: {
            invoiceNumber: result.bill.invoiceNumber,
            paymentMethod: parsed.data.paymentMethod,
            grandTotalPaise: result.bill.grandTotalPaise,
          },
        },
      });
    }

    return ok(result);
  } catch (err) {
    return fail(err);
  }
}
