import { Prisma } from "@prisma/client";

export interface RestaurantSettingsObj {
  gstin: string;
  legalName: string;
  address: string;
  fssaiNumber: string;
  shopLogoUrl: string | null;
  gstRateBps: number;
  gstInclusive: boolean;
  roundToNearestRupee: boolean;
  serviceChargeEnabled: boolean;
  serviceChargeBps: number;
  geofenceRadiusMeters: number;
  counterCodeRolloverTime: string;
  defaultLang: "en" | "ta";
}

export async function getPgRestaurantSettings(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  fallbackNameEn: string
): Promise<RestaurantSettingsObj> {
  const rows = await tx.restaurantSetting.findMany({
    where: { restaurantId },
  });
  const kv = new Map(rows.map((r) => [r.key, r.value]));
  const serviceChargeEnabled = Boolean(
    kv.get("billing.service_charge_enabled") ?? false
  );

  return {
    gstin: String(kv.get("restaurant.gstin") ?? "00AAAAA0000A1Z0"),
    legalName: String(kv.get("restaurant.legal_name") ?? fallbackNameEn),
    address: String(kv.get("restaurant.address") ?? ""),
    fssaiNumber: String(kv.get("restaurant.fssai") ?? "00000000000000"),
    shopLogoUrl: (kv.get("restaurant.logo_url") as string | null) ?? null,
    gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
    gstInclusive: Boolean(kv.get("billing.gst_inclusive") ?? false),
    roundToNearestRupee: Boolean(
      kv.get("billing.round_to_nearest_rupee") ?? true
    ),
    serviceChargeEnabled,
    serviceChargeBps: serviceChargeEnabled
      ? Number(kv.get("billing.service_charge_bps") ?? 0)
      : 0,
    geofenceRadiusMeters: Number(
      kv.get("ordering.geofence_radius_meters") ?? 200
    ),
    counterCodeRolloverTime: String(
      kv.get("ordering.counter_code_rollover_time") ?? "04:00"
    ),
    defaultLang: kv.get("ui.default_lang") === "ta" ? "ta" : "en",
  };
}

export async function upsertPgSetting(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  key: string,
  value: Prisma.InputJsonValue,
  updatedBy: string
) {
  await tx.restaurantSetting.upsert({
    where: { restaurantId_key: { restaurantId, key } },
    update: { value, updatedBy },
    create: { restaurantId, key, value, updatedBy },
  });
}
