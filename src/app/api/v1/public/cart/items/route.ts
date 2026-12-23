import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { cartItemUpsertSchema } from "@/lib/contracts";
import { requireActiveGuestSession } from "@/lib/session";
import { ensureCartSummary, withTenantContext } from "@/lib/store";

export async function PUT(req: Request) {
  try {
    const guest = await requireActiveGuestSession();
    const body = await req.json();
    const parsed = cartItemUpsertSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid cart item update.", 400);
    }

    return ok(
      withTenantContext(guest.restaurantId, (ctx) => {
        const dish = ctx.db.menuItems.find(
          (m) =>
            m.restaurantId === ctx.restaurantId &&
            m.id === parsed.data.menuItemId &&
            m.isActive
        );
        if (!dish) {
          throw new AppError("NOT_FOUND", "Dish not found.", 404);
        }
        if (parsed.data.quantity > 0 && dish.isSoldOut) {
          throw new AppError(
            "ITEM_SOLD_OUT",
            `${dish.nameEn} is currently sold out.`,
            409
          );
        }

        const idx = ctx.db.cartItems.findIndex(
          (c) =>
            c.restaurantId === ctx.restaurantId &&
            c.guestSessionId === guest.id &&
            c.menuItemId === dish.id
        );

        if (parsed.data.quantity === 0) {
          if (idx >= 0) ctx.db.cartItems.splice(idx, 1);
        } else if (idx >= 0) {
          const existing = ctx.db.cartItems[idx]!;
          existing.quantity = parsed.data.quantity;
          existing.notes = parsed.data.notes;
          existing.updatedAt = new Date().toISOString();
        } else {
          ctx.db.cartItems.push({
            id: randomUUID(),
            restaurantId: ctx.restaurantId,
            guestSessionId: guest.id,
            menuItemId: dish.id,
            quantity: parsed.data.quantity,
            notes: parsed.data.notes,
            updatedAt: new Date().toISOString(),
          });
        }

        return ensureCartSummary(ctx, guest.id);
      })
    );
  } catch (err) {
    return fail(err);
  }
}
