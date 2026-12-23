import { AppError, fail, ok } from "@/lib/api";
import { toggleSoldOutSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaffRoles([
      "KITCHEN",
      "CASHIER",
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }
    const { id } = await context.params;
    const body = await req.json();
    const parsed = toggleSoldOutSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid sold-out payload.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const item = ctx.db.menuItems.find(
          (m) => m.restaurantId === ctx.restaurantId && m.id === id
        );
        if (!item) {
          throw new AppError("NOT_FOUND", "Menu item not found.", 404);
        }
        const prev = item.isSoldOut;
        item.isSoldOut = parsed.data.isSoldOut;
        item.version += 1;

        ctx.emitEvent("menu.sold_out_changed", {
          menuItemId: item.id,
          isSoldOut: item.isSoldOut,
          version: item.version,
        });
        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "ITEM_SOLD_OUT_TOGGLED",
          entityType: "menu_item",
          entityId: item.id,
          oldValue: { isSoldOut: prev },
          newValue: { isSoldOut: item.isSoldOut },
        });

        return item;
      })
    );
  } catch (err) {
    return fail(err);
  }
}
