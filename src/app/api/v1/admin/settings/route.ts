import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const patchSettingsSchema = z.object({
  restaurantId: z.string().min(1).optional(),
  gstRateBps: z.number().int().min(0).max(2800).optional(),
  gstInclusive: z.boolean().optional(),
  roundToNearestRupee: z.boolean().optional(),
  serviceChargeEnabled: z.boolean().optional(),
  serviceChargeBps: z.number().int().min(0).max(2000).optional(),
  geofenceRadiusMeters: z.number().int().min(50).max(1000).optional(),
  counterCodeRolloverTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM 24-hour format")
    .optional(),
  fssaiNumber: z.string().max(20).optional(),
  defaultLang: z.enum(["en", "ta"]).optional(),
});

export async function GET(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
      "RESTAURANT_ADMIN",
    ]);
    const { searchParams } = new URL(req.url);
    const requestedId = searchParams.get("restaurantId");
    const isTycoo =
      staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT";
    const restaurantId =
      (isTycoo && requestedId ? requestedId : staff.restaurantId) ??
      (isTycoo ? "11111111-1111-4111-8111-111111111111" : null);

    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const r = ctx.getRestaurant();
        return {
          canEditTaxAndRules: isTycoo,
          settings: {
            restaurantId: r.id,
            nameEn: r.nameEn,
            gstin: r.gstin,
            fssaiNumber: r.fssaiNumber,
            gstRateBps: r.gstRateBps,
            gstInclusive: r.gstInclusive,
            roundToNearestRupee: r.roundToNearestRupee,
            serviceChargeEnabled: r.serviceChargeEnabled,
            serviceChargeBps: r.serviceChargeBps,
            geofenceRadiusMeters: r.geofenceRadiusMeters,
            counterCodeRolloverTime: r.counterCodeRolloverTime,
            defaultLang: r.defaultLang,
          },
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: Request) {
  try {
    // Strictly Tycoo-only for tax, billing, and ordering rule overrides
    const staff = await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const body = await req.json();
    const parsed = patchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid setting values.",
        400,
        parsed.error.flatten()
      );
    }

    const restaurantId =
      parsed.data.restaurantId ?? "11111111-1111-4111-8111-111111111111";

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const r = ctx.getRestaurant();
        const oldValue = {
          gstRateBps: r.gstRateBps,
          gstInclusive: r.gstInclusive,
          roundToNearestRupee: r.roundToNearestRupee,
          serviceChargeEnabled: r.serviceChargeEnabled,
          serviceChargeBps: r.serviceChargeBps,
          geofenceRadiusMeters: r.geofenceRadiusMeters,
          counterCodeRolloverTime: r.counterCodeRolloverTime,
          fssaiNumber: r.fssaiNumber,
          defaultLang: r.defaultLang,
        };

        if (parsed.data.gstRateBps !== undefined)
          r.gstRateBps = parsed.data.gstRateBps;
        if (parsed.data.gstInclusive !== undefined)
          r.gstInclusive = parsed.data.gstInclusive;
        if (parsed.data.roundToNearestRupee !== undefined)
          r.roundToNearestRupee = parsed.data.roundToNearestRupee;
        if (parsed.data.serviceChargeEnabled !== undefined) {
          r.serviceChargeEnabled = parsed.data.serviceChargeEnabled;
          if (!r.serviceChargeEnabled) r.serviceChargeBps = 0;
        }
        if (
          parsed.data.serviceChargeBps !== undefined &&
          r.serviceChargeEnabled
        ) {
          r.serviceChargeBps = parsed.data.serviceChargeBps;
        }
        if (parsed.data.geofenceRadiusMeters !== undefined)
          r.geofenceRadiusMeters = parsed.data.geofenceRadiusMeters;
        if (parsed.data.counterCodeRolloverTime !== undefined)
          r.counterCodeRolloverTime = parsed.data.counterCodeRolloverTime;
        if (parsed.data.fssaiNumber !== undefined)
          r.fssaiNumber = parsed.data.fssaiNumber.trim();
        if (parsed.data.defaultLang !== undefined)
          r.defaultLang = parsed.data.defaultLang;

        const newValue = {
          gstRateBps: r.gstRateBps,
          gstInclusive: r.gstInclusive,
          roundToNearestRupee: r.roundToNearestRupee,
          serviceChargeEnabled: r.serviceChargeEnabled,
          serviceChargeBps: r.serviceChargeBps,
          geofenceRadiusMeters: r.geofenceRadiusMeters,
          counterCodeRolloverTime: r.counterCodeRolloverTime,
          fssaiNumber: r.fssaiNumber,
          defaultLang: r.defaultLang,
        };

        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "SETTINGS_UPDATED",
          entityType: "restaurant_settings",
          entityId: r.id,
          oldValue,
          newValue,
        });

        return { settings: { restaurantId: r.id, ...newValue } };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
