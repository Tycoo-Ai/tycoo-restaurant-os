import { AppError, fail, ok } from "@/lib/api";
import { cartItemUpsertSchema } from "@/lib/contracts";
import { calculateLineTotals } from "@/lib/money";
import { withPgTenantContext } from "@/lib/prisma";
import { requireActiveGuestSession } from "@/lib/session";

export async function PUT(req: Request) {
  try {
    const guest = await requireActiveGuestSession();
    const body = await req.json();
    const parsed = cartItemUpsertSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid cart item update.", 400);
    }

    const data = await withPgTenantContext(guest.restaurantId, async (tx) => {
      const dish = await tx.menuItem.findFirst({
        where: {
          restaurantId: guest.restaurantId,
          id: parsed.data.menuItemId,
          isActive: true,
        },
      });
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

      if (parsed.data.quantity === 0) {
        await tx.cartItem.deleteMany({
          where: {
            restaurantId: guest.restaurantId,
            guestSessionId: guest.id,
            menuItemId: dish.id,
          },
        });
      } else {
        await tx.cartItem.upsert({
          where: {
            restaurantId_guestSessionId_menuItemId: {
              restaurantId: guest.restaurantId,
              guestSessionId: guest.id,
              menuItemId: dish.id,
            },
          },
          update: {
            quantity: parsed.data.quantity,
            notes: parsed.data.notes,
          },
          create: {
            restaurantId: guest.restaurantId,
            guestSessionId: guest.id,
            menuItemId: dish.id,
            quantity: parsed.data.quantity,
            notes: parsed.data.notes,
          },
        });
      }

      const [rows, settings] = await Promise.all([
        tx.cartItem.findMany({
          where: { restaurantId: guest.restaurantId, guestSessionId: guest.id },
        }),
        tx.restaurantSetting.findMany({
          where: { restaurantId: guest.restaurantId },
        }),
      ]);
      const kv = new Map(settings.map((s) => [s.key, s.value]));
      const gstRateBps = Number(kv.get("billing.gst_rate_bps") ?? 500);
      const gstInclusive = kv.get("billing.gst_mode") === "INCLUSIVE";

      const items = [];
      for (const row of rows) {
        const d = await tx.menuItem.findFirst({
          where: { restaurantId: guest.restaurantId, id: row.menuItemId },
        });
        if (!d) continue;
        const calc = calculateLineTotals({
          unitPricePaise: d.pricePaise,
          quantity: row.quantity,
          taxRateBps: gstRateBps,
          taxInclusive: gstInclusive,
        });
        items.push({
          menuItemId: d.id,
          nameEn: d.nameEn,
          nameTa: d.nameTa,
          dietaryType: d.dietaryType,
          unitPricePaise: d.pricePaise,
          quantity: row.quantity,
          notes: row.notes,
          isSoldOut: d.isSoldOut,
          ...calc,
        });
      }

      const subtotalPaise = items.reduce((s, i) => s + i.lineSubtotalPaise, 0);
      const taxTotalPaise = items.reduce((s, i) => s + i.lineTaxPaise, 0);
      const itemCount = items.reduce((s, i) => s + i.quantity, 0);

      return {
        items,
        itemCount,
        subtotalPaise,
        taxTotalPaise,
        totalPaise: subtotalPaise + taxTotalPaise,
        gstRateBps,
        gstExclusive: !gstInclusive,
      };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
