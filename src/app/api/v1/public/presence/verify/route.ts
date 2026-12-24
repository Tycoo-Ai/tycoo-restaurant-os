import { AppError, fail, ok } from "@/lib/api";
import { verifyPresenceSchema } from "@/lib/contracts";
import { haversineDistanceMeters } from "@/lib/geo";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireActiveGuestSession } from "@/lib/session";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitFailure,
} from "@/lib/store";

export async function POST(req: Request) {
  try {
    const guest = await requireActiveGuestSession();
    const body = await req.json();
    const parsed = verifyPresenceSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please provide location or a 4-digit counter code.",
        400
      );
    }

    const prisma = getPrisma();
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: guest.restaurantId },
    });
    if (!restaurant) {
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
    }

    const data = await withPgTenantContext(guest.restaurantId, async (tx) => {
      const now = new Date();
      if (parsed.data.method === "GEOFENCE") {
        const radiusSetting = await tx.restaurantSetting.findUnique({
          where: {
            restaurantId_key: {
              restaurantId: guest.restaurantId,
              key: "ordering.geofence_radius_meters",
            },
          },
        });
        const radiusMeters = Number(radiusSetting?.value ?? 200);
        const dist = haversineDistanceMeters(
          parsed.data.lat,
          parsed.data.lng,
          restaurant.latitude ?? 13.0418,
          restaurant.longitude ?? 80.2341
        );
        if (dist > radiusMeters) {
          throw new AppError(
            "PRESENCE_REQUIRED",
            `You appear to be ${dist} m away (limit ${radiusMeters} m). Please enter today's counter code from the cashier.`,
            403,
            { distanceMeters: dist, radiusMeters }
          );
        }
        await tx.guestSession.update({
          where: {
            restaurantId_id: { restaurantId: guest.restaurantId, id: guest.id },
          },
          data: { presenceVerifiedAt: now, presenceMethod: "GEOFENCE" },
        });
        return { verified: true, method: "GEOFENCE", distanceMeters: dist };
      }

      const rateKey = `counter:${guest.id}`;
      assertRateLimit(rateKey, 5, 10 * 60 * 1000);
      if (parsed.data.code !== restaurant.dailyCounterCode) {
        recordRateLimitFailure(rateKey, 5, 10 * 60 * 1000);
        throw new AppError(
          "COUNTER_CODE_INVALID",
          "That counter code does not match today's code. Please check with the cashier.",
          403
        );
      }
      clearRateLimit(rateKey);
      await tx.guestSession.update({
        where: {
          restaurantId_id: { restaurantId: guest.restaurantId, id: guest.id },
        },
        data: { presenceVerifiedAt: now, presenceMethod: "COUNTER_CODE" },
      });
      return { verified: true, method: "COUNTER_CODE" };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
