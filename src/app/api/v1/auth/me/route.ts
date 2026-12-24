import { fail, ok } from "@/lib/api";
import { getPgRestaurantSettings } from "@/lib/pg-settings";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { getStaffSession } from "@/lib/session";
import { getRawStore } from "@/lib/store";

export async function GET() {
  try {
    const session = await getStaffSession();
    if (!session) {
      return ok({ user: null });
    }

    if (process.env.DATABASE_URL) {
      const prisma = getPrisma();
      let restaurantInfo = null;
      if (session.restaurantId) {
        const rest = await prisma.restaurant.findUnique({
          where: { id: session.restaurantId },
        });
        if (rest) {
          const settings = await withPgTenantContext(rest.id, (tx) =>
            getPgRestaurantSettings(tx, rest.id, rest.nameEn)
          );
          restaurantInfo = {
            id: rest.id,
            nameEn: rest.nameEn,
            nameTa: rest.nameTa,
            shopLogoUrl: settings.shopLogoUrl,
            gstin: settings.gstin,
            gstRateBps: settings.gstRateBps,
            gstInclusive: settings.gstInclusive,
            defaultLang: settings.defaultLang,
          };
        }
      }
      return ok({ user: session, restaurant: restaurantInfo });
    }

    const db = getRawStore();
    const restaurant = session.restaurantId
      ? (db.restaurants.find((r) => r.id === session.restaurantId) ?? null)
      : null;
    return ok({
      user: session,
      restaurant: restaurant
        ? {
            id: restaurant.id,
            nameEn: restaurant.nameEn,
            nameTa: restaurant.nameTa,
            shopLogoUrl: restaurant.shopLogoUrl,
            gstin: restaurant.gstin,
            gstRateBps: restaurant.gstRateBps,
            gstInclusive: restaurant.gstInclusive,
            defaultLang: restaurant.defaultLang,
          }
        : null,
    });
  } catch (err) {
    return fail(err);
  }
}
