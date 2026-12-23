import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { computeGroupBill, withTenantContext } from "@/lib/store";

export async function GET() {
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

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const openGroups = ctx.db.diningGroups
          .filter(
            (g) => g.restaurantId === ctx.restaurantId && g.status === "OPEN"
          )
          .map((g) => {
            const visit = ctx.db.visits.find((v) => v.id === g.visitId);
            const table = visit
              ? ctx.db.tables.find((t) => t.id === visit.tableId)
              : undefined;
            const bill = ctx.db.bills.find(
              (b) =>
                b.restaurantId === ctx.restaurantId && b.diningGroupId === g.id
            );
            const computed = computeGroupBill(ctx, g.id);
            return {
              diningGroupId: g.id,
              groupNumber: g.groupNumber,
              tableNumber: table?.tableNumber ?? 0,
              joinCode: g.joinCode,
              billId: bill?.id ?? "",
              billStatus: bill?.status ?? "OPEN",
              orders: computed.orders,
              subtotalPaise: computed.subtotalPaise,
              cgstPaise: computed.cgstPaise,
              sgstPaise: computed.sgstPaise,
              serviceChargePaise: computed.serviceChargePaise,
              roundOffPaise: computed.roundOffPaise,
              grandTotalPaise: computed.grandTotalPaise,
            };
          });

        const closedBills = ctx.db.bills
          .filter(
            (b) =>
              b.restaurantId === ctx.restaurantId && b.status === "PAID_CLOSED"
          )
          .slice(-10)
          .reverse();

        return {
          restaurant: {
            legalName: restaurant.legalName,
            address: restaurant.address,
            gstin: restaurant.gstin,
            gstRateBps: restaurant.gstRateBps,
            serviceChargeEnabled: restaurant.serviceChargeEnabled,
            counterCode: restaurant.counterCode,
          },
          openGroups,
          closedBills,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
