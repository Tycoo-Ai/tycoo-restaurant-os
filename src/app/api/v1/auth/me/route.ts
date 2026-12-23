import { fail, ok } from "@/lib/api";
import { getStaffSession } from "@/lib/session";
import { getRawStore } from "@/lib/store";

export async function GET() {
  try {
    const session = await getStaffSession();
    if (!session) {
      return ok({ user: null });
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
