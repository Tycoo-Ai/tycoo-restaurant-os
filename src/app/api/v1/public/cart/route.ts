import { fail, ok } from "@/lib/api";
import { calculateLineTotals } from "@/lib/money";
import { withPgTenantContext } from "@/lib/prisma";
import { requireActiveGuestSession } from "@/lib/session";

export async function GET() {
  try {
    const guest = await requireActiveGuestSession();
    const data = await withPgTenantContext(guest.restaurantId, async (tx) => {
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
        const dish = await tx.menuItem.findFirst({
          where: { restaurantId: guest.restaurantId, id: row.menuItemId },
        });
        if (!dish) continue;
        const calc = calculateLineTotals({
          unitPricePaise: dish.pricePaise,
          quantity: row.quantity,
          taxRateBps: gstRateBps,
          taxInclusive: gstInclusive,
        });
        items.push({
          menuItemId: dish.id,
          nameEn: dish.nameEn,
          nameTa: dish.nameTa,
          dietaryType: dish.dietaryType,
          unitPricePaise: dish.pricePaise,
          quantity: row.quantity,
          notes: row.notes,
          isSoldOut: dish.isSoldOut,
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
