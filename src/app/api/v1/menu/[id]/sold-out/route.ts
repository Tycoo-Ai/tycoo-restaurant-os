import { AppError, fail, ok } from "@/lib/api";
import { toggleSoldOutSchema } from "@/lib/contracts";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";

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

    const result = await withPgTenantContext(restaurantId, async (tx) => {
      const item = await tx.menuItem.findFirst({ where: { restaurantId, id } });
      if (!item) {
        throw new AppError("NOT_FOUND", "Menu item not found.", 404);
      }

      const updated = await tx.menuItem.update({
        where: { restaurantId_id: { restaurantId, id } },
        data: { isSoldOut: parsed.data.isSoldOut, version: { increment: 1 } },
      });

      await tx.outboxEvent.create({
        data: {
          restaurantId,
          eventType: "menu.sold_out_changed",
          payload: {
            menuItemId: updated.id,
            isSoldOut: updated.isSoldOut,
            version: updated.version,
          },
        },
      });

      return { item: updated, prevSoldOut: item.isSoldOut };
    });

    await getPrisma().auditLog.create({
      data: {
        restaurantId,
        actorUserId: staff.userId,
        actorRole: staff.role,
        action: "ITEM_SOLD_OUT_TOGGLED",
        entityType: "menu_item",
        entityId: id,
        oldValue: { isSoldOut: result.prevSoldOut },
        newValue: { isSoldOut: result.item.isSoldOut },
      },
    });

    return ok(result.item);
  } catch (err) {
    return fail(err);
  }
}
