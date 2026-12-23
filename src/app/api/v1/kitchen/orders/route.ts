import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "KITCHEN",
      "RESTAURANT_ADMIN",
      "CASHIER",
      "WAITER",
      "TYCOO_OWNER",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Select a restaurant context first.",
        400
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const orders = ctx.db.orders
          .filter(
            (o) =>
              o.restaurantId === ctx.restaurantId &&
              (o.status === "PLACED" ||
                o.status === "PREPARING" ||
                o.status === "READY")
          )
          .sort((a, b) => a.placedAt.localeCompare(b.placedAt));
        const menuItems = ctx.db.menuItems
          .filter((m) => m.restaurantId === ctx.restaurantId && m.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        return { orders, menuItems };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
