import { AppError, fail, ok } from "@/lib/api";
import { getPgRestaurantSettings } from "@/lib/pg-settings";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

export async function GET(
  _req: Request,
  context: { params: Promise<{ billId: string }> }
) {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? DEFAULT_RESTAURANT_ID
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const { billId } = await context.params;

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const [restaurant, bill] = await Promise.all([
            tx.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
            tx.bill.findFirst({ where: { restaurantId, id: billId } }),
          ]);
          if (!bill) {
            throw new AppError("NOT_FOUND", "Invoice not found.", 404);
          }
          const [settings, group, orders, payments] = await Promise.all([
            getPgRestaurantSettings(tx, restaurantId, restaurant.nameEn),
            tx.diningGroup.findUnique({ where: { id: bill.diningGroupId } }),
            tx.order.findMany({
              where: {
                restaurantId,
                diningGroupId: bill.diningGroupId,
                status: { not: "CANCELLED" },
              },
            }),
            tx.payment.findMany({
              where: { restaurantId, billId: bill.id },
            }),
          ]);
          const visit = group
            ? await tx.visit.findUnique({ where: { id: group.visitId } })
            : null;
          const table = visit
            ? await tx.diningTable.findUnique({ where: { id: visit.tableId } })
            : null;
          const orderIds = orders.map((o) => o.id);
          const items =
            orderIds.length > 0
              ? await tx.orderItem.findMany({
                  where: { restaurantId, orderId: { in: orderIds } },
                })
              : [];

          return {
            supplier: {
              brand: "Tycoo Dining",
              displayNameEn: restaurant.nameEn,
              displayNameTa: restaurant.nameTa,
              legalName: settings.legalName,
              address: settings.address,
              gstin: bill.gstinSnapshot || settings.gstin,
              fssaiNumber: settings.fssaiNumber,
              hsnSac: "996331",
              gstRateBps: settings.gstRateBps,
            },
            bill: {
              id: bill.id,
              invoiceNumber: bill.invoiceNumber,
              status: bill.status,
              subtotalPaise: Number(bill.subtotalPaise),
              cgstPaise: Number(bill.cgstPaise),
              sgstPaise: Number(bill.sgstPaise),
              serviceChargePaise: Number(bill.serviceChargePaise),
              roundOffPaise: bill.roundOffPaise,
              grandTotalPaise: Number(bill.grandTotalPaise),
              closedAt: bill.closedAt?.toISOString() ?? null,
            },
            tableNumber: table?.tableNumber ?? 0,
            groupNumber: group?.groupNumber ?? 1,
            items: items.map((it) => ({
              ...it,
              lineSubtotalPaise: Number(it.lineSubtotalPaise),
              lineTaxPaise: Number(it.lineTaxPaise),
            })),
            payments: payments.map((p) => ({
              id: p.id,
              method: p.method,
              amountPaise: Number(p.amountPaise),
              createdAt: p.createdAt.toISOString(),
            })),
          };
        })
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const bill = ctx.db.bills.find(
          (b) => b.restaurantId === ctx.restaurantId && b.id === billId
        );
        if (!bill) {
          throw new AppError("NOT_FOUND", "Invoice not found.", 404);
        }
        const group = ctx.db.diningGroups.find(
          (g) => g.id === bill.diningGroupId
        );
        const visit = group
          ? ctx.db.visits.find((v) => v.id === group.visitId)
          : undefined;
        const table = visit
          ? ctx.db.tables.find((t) => t.id === visit.tableId)
          : undefined;
        const orders = ctx.db.orders.filter(
          (o) =>
            o.restaurantId === ctx.restaurantId &&
            o.diningGroupId === bill.diningGroupId &&
            o.status !== "CANCELLED"
        );
        const payments = ctx.db.payments.filter(
          (p) => p.restaurantId === ctx.restaurantId && p.billId === bill.id
        );

        return {
          supplier: {
            brand: "Tycoo Dining",
            displayNameEn: restaurant.nameEn,
            displayNameTa: restaurant.nameTa,
            legalName: restaurant.legalName,
            address: restaurant.address,
            gstin: bill.gstinSnapshot || restaurant.gstin,
            fssaiNumber: restaurant.fssaiNumber,
            hsnSac: "996331",
            gstRateBps: restaurant.gstRateBps,
          },
          bill,
          tableNumber: table?.tableNumber ?? 0,
          groupNumber: group?.groupNumber ?? 1,
          items: orders.flatMap((o) => o.items),
          payments,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
