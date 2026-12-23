import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "WAITER",
      "RESTAURANT_ADMIN",
      "CASHIER",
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
        const tables = ctx.db.tables
          .filter((t) => t.restaurantId === ctx.restaurantId && t.isActive)
          .map((t) => {
            const openVisit = ctx.db.visits.find(
              (v) =>
                v.restaurantId === ctx.restaurantId &&
                v.tableId === t.id &&
                v.status === "OPEN"
            );
            const openGroups = openVisit
              ? ctx.db.diningGroups.filter(
                  (g) =>
                    g.restaurantId === ctx.restaurantId &&
                    g.visitId === openVisit.id &&
                    g.status === "OPEN"
                )
              : [];
            return {
              ...t,
              occupied: Boolean(openVisit),
              openGroupCount: openGroups.length,
            };
          });

        const calls = ctx.db.waiterCalls.filter(
          (c) => c.restaurantId === ctx.restaurantId && c.status !== "RESOLVED"
        );
        const readyOrders = ctx.db.orders.filter(
          (o) => o.restaurantId === ctx.restaurantId && o.status === "READY"
        );

        return {
          counterCode: restaurant.counterCode,
          tables,
          calls,
          readyOrders,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
