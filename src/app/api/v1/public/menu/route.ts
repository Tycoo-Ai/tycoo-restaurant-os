import { AppError, fail, ok } from "@/lib/api";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    if (!token) {
      throw new AppError("VALIDATION_ERROR", "QR token is required.", 400);
    }

    const prisma = getPrisma();
    const qr = await prisma.qrCode.findUnique({ where: { token } });
    if (!qr || qr.status !== "ACTIVE") {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: qr.restaurantId },
    });
    if (!restaurant) {
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
    }

    const data = await withPgTenantContext(qr.restaurantId, async (tx) => {
      const [categories, items, settings] = await Promise.all([
        tx.menuCategory.findMany({
          where: { restaurantId: qr.restaurantId, isActive: true },
          orderBy: { sortOrder: "asc" },
        }),
        tx.menuItem.findMany({
          where: { restaurantId: qr.restaurantId, isActive: true },
          orderBy: { sortOrder: "asc" },
        }),
        tx.restaurantSetting.findMany({
          where: { restaurantId: qr.restaurantId },
        }),
      ]);
      const kv = new Map(settings.map((s) => [s.key, s.value]));

      return {
        restaurant: {
          id: restaurant.id,
          nameEn: restaurant.nameEn,
          nameTa: restaurant.nameTa,
          defaultLang: (kv.get("features.default_customer_lang") === "ta"
            ? "ta"
            : "en") as "en" | "ta",
          gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
          gstExclusive: kv.get("billing.gst_mode") !== "INCLUSIVE",
        },
        categories,
        items,
      };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
