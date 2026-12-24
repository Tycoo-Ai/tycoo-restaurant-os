"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";
import {
  Button,
  Card,
  ErrorState,
  Input,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";

interface SettingsPayload {
  restaurantId: string;
  nameEn: string;
  gstin: string;
  fssaiNumber: string;
  gstRateBps: number;
  gstInclusive: boolean;
  roundToNearestRupee: boolean;
  serviceChargeEnabled: boolean;
  serviceChargeBps: number;
  geofenceRadiusMeters: number;
  counterCodeRolloverTime: string;
  defaultLang: "en" | "ta";
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/settings");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(
          json.error?.message ||
            "Please sign in as Tycoo Owner or Restaurant Admin."
        );
        return;
      }
      setError(null);
      setCanEdit(json.data.canEditTaxAndRules);
      setSettings(json.data.settings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: settings.restaurantId,
          gstRateBps: settings.gstRateBps,
          gstInclusive: settings.gstInclusive,
          roundToNearestRupee: settings.roundToNearestRupee,
          serviceChargeEnabled: settings.serviceChargeEnabled,
          serviceChargeBps: settings.serviceChargeEnabled
            ? settings.serviceChargeBps
            : 0,
          geofenceRadiusMeters: settings.geofenceRadiusMeters,
          counterCodeRolloverTime: settings.counterCodeRolloverTime,
          fssaiNumber: settings.fssaiNumber,
          defaultLang: settings.defaultLang,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setToast(json.error?.message || "Failed to save settings.");
        return;
      }
      setToast(
        "Settings saved & audit logged! Tax changes apply to new orders only."
      );
      window.setTimeout(() => setToast(null), 4000);
      await load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Tax, Billing & Ordering Settings" />
      <main className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <Skeleton theme="staff" className="h-64 w-full" />
        ) : error || !settings ? (
          <div className="max-w-md space-y-3">
            <ErrorState
              theme="staff"
              title="Access Required"
              message={error || "Not found"}
            />
            <Link
              href="/staff/login"
              className="inline-flex h-10 px-4 items-center rounded-xl bg-[#FACC15] text-[#000000] text-sm font-semibold"
            >
              Go to Staff Login
            </Link>
          </div>
        ) : (
          <Card theme="staff" padding="lg">
            <form onSubmit={save} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#FACC15]">
                    {settings.nameEn}
                  </h2>
                  <p className="text-xs text-neutral-400">
                    GSTIN: {settings.gstin} • Every change writes an immutable
                    audit log entry.
                  </p>
                </div>
                <StatusBadge
                  theme="staff"
                  label={
                    canEdit ? "Tycoo Edit Enabled" : "Read-Only (Tycoo-Only)"
                  }
                  emphasis={canEdit ? "highlight" : "neutral"}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-white">
                    GST Rate
                  </label>
                  <select
                    disabled={!canEdit}
                    value={settings.gstRateBps}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        gstRateBps: Number(e.target.value),
                      })
                    }
                    className="h-11 rounded-xl bg-neutral-900 border border-neutral-700 px-3 text-sm text-white disabled:opacity-50"
                  >
                    <option value={500}>5% GST (Standalone, no ITC)</option>
                    <option value={1200}>12% GST</option>
                    <option value={1800}>18% GST (Specified premises)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-white">
                    Tax Pricing Mode
                  </label>
                  <select
                    disabled={!canEdit}
                    value={settings.gstInclusive ? "INCLUSIVE" : "EXCLUSIVE"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        gstInclusive: e.target.value === "INCLUSIVE",
                      })
                    }
                    className="h-11 rounded-xl bg-neutral-900 border border-neutral-700 px-3 text-sm text-white disabled:opacity-50"
                  >
                    <option value="EXCLUSIVE">
                      Tax-Exclusive (shows &quot;GST extra&quot;)
                    </option>
                    <option value="INCLUSIVE">Tax-Inclusive</option>
                  </select>
                </div>

                <Input
                  theme="staff"
                  label="Geofence Radius (meters)"
                  type="number"
                  min={50}
                  max={1000}
                  disabled={!canEdit}
                  value={settings.geofenceRadiusMeters}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      geofenceRadiusMeters: Number(e.target.value),
                    })
                  }
                  helperText="Checked only on Place Order (default 200 m)"
                />

                <Input
                  theme="staff"
                  label="Counter Code Rollover Time (HH:MM)"
                  disabled={!canEdit}
                  value={settings.counterCodeRolloverTime}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      counterCodeRolloverTime: e.target.value,
                    })
                  }
                  helperText="Local restaurant time (default 04:00)"
                />

                <Input
                  theme="staff"
                  label="14-Digit FSSAI Licence No."
                  disabled={!canEdit}
                  value={settings.fssaiNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, fssaiNumber: e.target.value })
                  }
                />

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-white">
                    Default Customer Language
                  </label>
                  <select
                    disabled={!canEdit}
                    value={settings.defaultLang}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        defaultLang: e.target.value === "ta" ? "ta" : "en",
                      })
                    }
                    className="h-11 rounded-xl bg-neutral-900 border border-neutral-700 px-3 text-sm text-white disabled:opacity-50"
                  >
                    <option value="en">English</option>
                    <option value="ta">தமிழ் (Tamil)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 border-t border-neutral-800 pt-4 text-sm">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settings.roundToNearestRupee}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        roundToNearestRupee: e.target.checked,
                      })
                    }
                    className="accent-[#FACC15] h-4 w-4"
                  />
                  <span>
                    Round final bill total to nearest ₹1 (separate round-off
                    line)
                  </span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={settings.serviceChargeEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        serviceChargeEnabled: e.target.checked,
                        serviceChargeBps: e.target.checked
                          ? settings.serviceChargeBps || 500
                          : 0,
                      })
                    }
                    className="accent-[#FACC15] h-4 w-4"
                  />
                  <span>
                    Enable optional service charge (OFF by default; never
                    auto-added)
                  </span>
                </label>
              </div>

              {canEdit ? (
                <Button type="submit" theme="staff" fullWidth loading={saving}>
                  Save Settings &amp; Write Audit Log
                </Button>
              ) : null}
            </form>
          </Card>
        )}
      </main>
    </div>
  );
}
