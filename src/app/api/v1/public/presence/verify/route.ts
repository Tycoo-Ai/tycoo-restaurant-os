import { AppError, fail, ok } from "@/lib/api";
import { verifyPresenceSchema } from "@/lib/contracts";
import { haversineDistanceMeters } from "@/lib/geo";
import { requireActiveGuestSession } from "@/lib/session";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitFailure,
  withTenantContext,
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

    return ok(
      withTenantContext(guest.restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const now = new Date().toISOString();

        if (parsed.data.method === "GEOFENCE") {
          const dist = haversineDistanceMeters(
            parsed.data.lat,
            parsed.data.lng,
            restaurant.latitude,
            restaurant.longitude
          );
          if (dist > restaurant.geofenceRadiusMeters) {
            throw new AppError(
              "PRESENCE_REQUIRED",
              `You appear to be ${dist} m away (limit ${restaurant.geofenceRadiusMeters} m). Please enter today's counter code from the cashier.`,
              403,
              {
                distanceMeters: dist,
                radiusMeters: restaurant.geofenceRadiusMeters,
              }
            );
          }
          guest.presenceVerifiedAt = now;
          guest.presenceMethod = "GEOFENCE";
          return { verified: true, method: "GEOFENCE", distanceMeters: dist };
        }

        const rateKey = `counter:${guest.id}`;
        assertRateLimit(rateKey, 5, 10 * 60 * 1000);
        if (parsed.data.code !== restaurant.counterCode) {
          recordRateLimitFailure(rateKey, 5, 10 * 60 * 1000);
          throw new AppError(
            "COUNTER_CODE_INVALID",
            "That counter code does not match today's code. Please check with the cashier.",
            403
          );
        }
        clearRateLimit(rateKey);
        guest.presenceVerifiedAt = now;
        guest.presenceMethod = "COUNTER_CODE";
        return { verified: true, method: "COUNTER_CODE" };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
