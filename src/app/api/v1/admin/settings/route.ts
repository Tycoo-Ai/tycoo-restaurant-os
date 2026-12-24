import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { getPgRestaurantSettings, upsertPgSetting } from "@/lib/pg-settings";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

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
      (isTycoo ? DEFAULT_RESTAURANT_ID : null);

    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const r = await tx.restaurant.findUnique({
            where: { id: restaurantId },
          });
          if (!r) {
            throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
          }
          const s = await getPgRestaurantSettings(tx, r.id, r.nameEn);
          return {
            canEditTaxAndRules: isTycoo,
            settings: {
              restaurantId: r.id,
              nameEn: r.nameEn,
              gstin: s.gstin,
              fssaiNumber: s.fssaiNumber,
              gstRateBps: s.gstRateBps,
              gstInclusive: s.gstInclusive,
              roundToNearestRupee: s.roundToNearestRupee,
              serviceChargeEnabled: s.serviceChargeEnabled,
              serviceChargeBps: s.serviceChargeBps,
              geofenceRadiusMeters: s.geofenceRadiusMeters,
              counterCodeRolloverTime: s.counterCodeRolloverTime,
              defaultLang: s.defaultLang,
            },
          };
        })
      );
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

    const restaurantId = parsed.data.restaurantId ?? DEFAULT_RESTAURANT_ID;

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const r = await tx.restaurant.findUnique({
            where: { id: restaurantId },
          });
          if (!r) {
            throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
          }
          const prev = await getPgRestaurantSettings(tx, r.id, r.nameEn);
          const oldValue = {
            gstRateBps: prev.gstRateBps,
            gstInclusive: prev.gstInclusive,
            roundToNearestRupee: prev.roundToNearestRupee,
            serviceChargeEnabled: prev.serviceChargeEnabled,
            serviceChargeBps: prev.serviceChargeBps,
            geofenceRadiusMeters: prev.geofenceRadiusMeters,
            counterCodeRolloverTime: prev.counterCodeRolloverTime,
            fssaiNumber: prev.fssaiNumber,
            defaultLang: prev.defaultLang,
          };

          const nextEnabled =
            parsed.data.serviceChargeEnabled ?? prev.serviceChargeEnabled;
          const nextServiceChargeBps = !nextEnabled
            ? 0
            : (parsed.data.serviceChargeBps ?? prev.serviceChargeBps);

          const updates: Array<[string, string | number | boolean]> = [];
          if (parsed.data.gstRateBps !== undefined)
            updates.push(["billing.gst_rate_bps", parsed.data.gstRateBps]);
          if (parsed.data.gstInclusive !== undefined)
            updates.push(["billing.gst_inclusive", parsed.data.gstInclusive]);
          if (parsed.data.roundToNearestRupee !== undefined)
            updates.push([
              "billing.round_to_nearest_rupee",
              parsed.data.roundToNearestRupee,
            ]);
          updates.push(["billing.service_charge_enabled", nextEnabled]);
          updates.push(["billing.service_charge_bps", nextServiceChargeBps]);
          if (parsed.data.geofenceRadiusMeters !== undefined)
            updates.push([
              "ordering.geofence_radius_meters",
              parsed.data.geofenceRadiusMeters,
            ]);
          if (parsed.data.counterCodeRolloverTime !== undefined)
            updates.push([
              "ordering.counter_code_rollover_time",
              parsed.data.counterCodeRolloverTime,
            ]);
          if (parsed.data.fssaiNumber !== undefined)
            updates.push(["restaurant.fssai", parsed.data.fssaiNumber.trim()]);
          if (parsed.data.defaultLang !== undefined)
            updates.push(["ui.default_lang", parsed.data.defaultLang]);

          for (const [k, v] of updates) {
            await upsertPgSetting(tx, r.id, k, v, staff.userId);
          }

          const next = await getPgRestaurantSettings(tx, r.id, r.nameEn);
          const newValue = {
            gstRateBps: next.gstRateBps,
            gstInclusive: next.gstInclusive,
            roundToNearestRupee: next.roundToNearestRupee,
            serviceChargeEnabled: next.serviceChargeEnabled,
            serviceChargeBps: next.serviceChargeBps,
            geofenceRadiusMeters: next.geofenceRadiusMeters,
            counterCodeRolloverTime: next.counterCodeRolloverTime,
            fssaiNumber: next.fssaiNumber,
            defaultLang: next.defaultLang,
          };

          await tx.auditLog.create({
            data: {
              restaurantId: r.id,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action: "SETTINGS_UPDATED",
              entityType: "restaurant_settings",
              entityId: r.id,
              oldValue,
              newValue,
            },
          });

          return { settings: { restaurantId: r.id, ...newValue } };
        })
      );
    }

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
