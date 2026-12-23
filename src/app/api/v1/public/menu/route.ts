import { AppError, fail, ok } from "@/lib/api";
import { getRawStore, withTenantContext } from "@/lib/store";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    if (!token) {
      throw new AppError("VALIDATION_ERROR", "QR token is required.", 400);
    }

    const db = getRawStore();
    const qr = db.qrCodes.find(
      (q) => q.token === token && q.status === "ACTIVE"
    );
    if (!qr) {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    return ok(
      withTenantContext(qr.restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const categories = ctx.db.categories
          .filter((c) => c.restaurantId === ctx.restaurantId && c.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const items = ctx.db.menuItems
          .filter((m) => m.restaurantId === ctx.restaurantId && m.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        return {
          restaurant: {
            id: restaurant.id,
            nameEn: restaurant.nameEn,
            nameTa: restaurant.nameTa,
            defaultLang: restaurant.defaultLang,
            gstRateBps: restaurant.gstRateBps,
            gstExclusive: !restaurant.gstInclusive,
          },
          categories,
          items,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
