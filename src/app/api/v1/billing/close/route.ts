import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { closeBillSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { computeGroupBill, withTenantContext } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
    ]);
    if (!staff.restaurantId) {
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

    return ok(
      withTenantContext(staff.restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const bill = ctx.db.bills.find(
          (b) =>
            b.restaurantId === ctx.restaurantId &&
            b.diningGroupId === parsed.data.diningGroupId
        );
        if (!bill) {
          throw new AppError(
            "NOT_FOUND",
            "Bill not found for dining group.",
            404
          );
        }

        // Idempotent replay check
        if (
          bill.status === "PAID_CLOSED" &&
          bill.closeIdempotencyKey === parsed.data.idempotencyKey
        ) {
          return { replayed: true, bill };
        }
        if (bill.status === "PAID_CLOSED") {
          throw new AppError(
            "IDEMPOTENCY_CONFLICT",
            "This bill is already closed.",
            409
          );
        }

        const computed = computeGroupBill(ctx, parsed.data.diningGroupId);
        const now = new Date().toISOString();
        const invoiceNumber = `${restaurant.invoicePrefix}-${new Date().getFullYear()}-${String(
          restaurant.invoiceSeq
        ).padStart(4, "0")}`;
        restaurant.invoiceSeq += 1;

        bill.invoiceNumber = invoiceNumber;
        bill.status = "PAID_CLOSED";
        bill.subtotalPaise = computed.subtotalPaise;
        bill.cgstPaise = computed.cgstPaise;
        bill.sgstPaise = computed.sgstPaise;
        bill.serviceChargePaise = computed.serviceChargePaise;
        bill.roundOffPaise = computed.roundOffPaise;
        bill.grandTotalPaise = computed.grandTotalPaise;
        bill.gstinSnapshot = restaurant.gstin;
        bill.closeIdempotencyKey = parsed.data.idempotencyKey;
        bill.closedBy = staff.userId;
        bill.closedAt = now;

        const payment = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          billId: bill.id,
          idempotencyKey: parsed.data.idempotencyKey,
          method: parsed.data.paymentMethod,
          amountPaise: parsed.data.amountPaise,
          reference: parsed.data.reference,
          recordedBy: staff.userId,
          createdAt: now,
        };
        ctx.db.payments.push(payment);

        // Close group & immediately terminate all guest ordering sessions in this group
        const group = ctx.db.diningGroups.find(
          (g) =>
            g.restaurantId === ctx.restaurantId &&
            g.id === parsed.data.diningGroupId
        );
        if (group) {
          group.status = "CLOSED";
          group.closedAt = now;

          for (const gs of ctx.db.guestSessions) {
            if (
              gs.restaurantId === ctx.restaurantId &&
              gs.diningGroupId === group.id
            ) {
              gs.isActive = false;
            }
          }

          // Free table ONLY when every DiningGroup in its open Visit is CLOSED
          const remainingOpen = ctx.db.diningGroups.some(
            (g) =>
              g.restaurantId === ctx.restaurantId &&
              g.visitId === group.visitId &&
              g.status === "OPEN"
          );
          if (!remainingOpen) {
            const visit = ctx.db.visits.find(
              (v) =>
                v.restaurantId === ctx.restaurantId && v.id === group.visitId
            );
            if (visit) {
              visit.status = "CLOSED";
              visit.closedAt = now;
            }
          }
        }

        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "BILL_PAID_CLOSED",
          entityType: "bill",
          entityId: bill.id,
          oldValue: { status: "OPEN" },
          newValue: {
            invoiceNumber,
            paymentMethod: parsed.data.paymentMethod,
            grandTotalPaise: bill.grandTotalPaise,
          },
        });
        ctx.emitEvent("bill.closed", {
          billId: bill.id,
          diningGroupId: bill.diningGroupId,
        });

        return { replayed: false, bill, payment };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
