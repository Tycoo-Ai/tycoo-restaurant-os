"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Button,
  Card,
  ErrorState,
  Input,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";

interface RestaurantDetail {
  id: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  legalName: string;
  address: string;
  gstin: string;
  fssaiNumber: string;
  shopLogoUrl: string | null;
  status: "ACTIVE" | "SUSPENDED";
  gstRateBps: number;
  counterCode: string;
}

interface TableQr {
  id: string;
  tableNumber: number;
  occupied: boolean;
  qrToken: string | null;
  qrSvg: string;
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface AuditEntry {
  id: string;
  action: string;
  actorRole: string;
  entityType: string;
  createdAt: string;
}

export default function TycooRestaurantWorkspacePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [tab, setTab] = useState<"qrs" | "details" | "staff" | "audit">("qrs");
  const [rest, setRest] = useState<RestaurantDetail | null>(null);
  const [tables, setTables] = useState<TableQr[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Edit fields
  const [nameEn, setNameEn] = useState("");
  const [nameTa, setNameTa] = useState("");
  const [legalName, setLegalName] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/tycoo/restaurants/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Could not load restaurant block.");
        return;
      }
      setError(null);
      const r = json.data.restaurant as RestaurantDetail;
      setRest(r);
      setNameEn(r.nameEn);
      setNameTa(r.nameTa);
      setLegalName(r.legalName);
      setAddress(r.address);
      setGstin(r.gstin);
      setTables(json.data.tables);
      setStaff(json.data.staff);
      setAuditLogs(json.data.auditLogs);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patchShop(payload: Record<string, unknown>, message: string) {
    const res = await fetch(`/api/v1/tycoo/restaurants/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      flash(message);
      await load();
    } else {
      const j = await res.json();
      flash(j.error?.message || "Update failed.");
    }
  }

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void patchShop({ shopLogoUrl: reader.result }, "Shop logo updated!");
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="border-b border-neutral-800 px-4 py-3 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/tycoo"
              className="text-xs font-bold text-[#FACC15] hover:underline"
            >
              ← All Shops
            </Link>
            {/* Dual Logos: Tycoo AI + Shop Logo */}
            <div className="flex items-center gap-2 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/tycoo-ai-logo-dark.png"
                alt="Tycoo AI"
                className="h-7 w-auto object-contain"
              />
              <span className="text-neutral-500 font-bold">×</span>
              {rest?.shopLogoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={rest.shopLogoUrl}
                  alt={rest.nameEn}
                  className="h-7 w-7 rounded-lg bg-white object-cover"
                />
              ) : (
                <span className="h-7 w-7 rounded-lg bg-white text-[11px] font-black text-black flex items-center justify-center">
                  {rest?.nameEn?.slice(0, 2).toUpperCase() || "SH"}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold truncate">
                {rest?.nameEn || "Loading..."}
              </h1>
              <p className="text-[11px] text-neutral-400 truncate">
                {rest ? `${rest.nameTa} • GSTIN: ${rest.gstin}` : ""}
              </p>
            </div>
          </div>

          {rest ? (
            <div className="flex items-center gap-2">
              <StatusBadge
                theme="staff"
                label={rest.status}
                emphasis={rest.status === "ACTIVE" ? "highlight" : "neutral"}
              />
              <Button
                size="sm"
                variant="secondary"
                theme="staff"
                onClick={() =>
                  void patchShop(
                    {
                      status: rest.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                    },
                    `Shop ${rest.status === "ACTIVE" ? "suspended" : "activated"}`
                  )
                }
              >
                {rest.status === "ACTIVE" ? "Suspend" : "Activate"}
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <Skeleton theme="staff" className="h-56 w-full" />
        ) : error || !rest ? (
          <ErrorState
            theme="staff"
            title="Access Required"
            message={error || "Not found"}
          />
        ) : (
          <>
            {/* Workspace Tabs */}
            <div className="flex flex-wrap gap-2 print:hidden">
              {(
                [
                  ["qrs", `Tables & QR Cards (${tables.length})`],
                  ["details", "Shop Details & Logo"],
                  ["staff", `Admin & Staff (${staff.length})`],
                  ["audit", `Audit Log (${auditLogs.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    tab === key
                      ? "bg-[#FACC15] text-[#000000]"
                      : "bg-neutral-900 text-neutral-300 border border-neutral-800 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "qrs" ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <p className="text-xs text-neutral-400">
                    Each QR belongs strictly to <strong>{rest.nameEn}</strong>.
                    Download/print and hand over to the shop.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      theme="staff"
                      onClick={() => window.print()}
                    >
                      Print QR Cards
                    </Button>
                    <Button
                      size="sm"
                      theme="staff"
                      onClick={() =>
                        void patchShop(
                          { addTable: true },
                          "New table & QR created!"
                        )
                      }
                    >
                      + Add Table &amp; QR
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2">
                  {tables.map((t) => (
                    <article
                      key={t.id}
                      className="bg-white text-black rounded-3xl border-4 border-[#FACC15] p-5 flex flex-col items-center text-center gap-3 break-inside-avoid"
                    >
                      {/* Dual Logo Header on QR Card */}
                      <div className="flex items-center justify-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/tycoo-ai-logo.png"
                          alt="Tycoo AI"
                          className="h-5 w-auto object-contain"
                        />
                        <span className="text-neutral-300 font-bold">×</span>
                        {rest.shopLogoUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={rest.shopLogoUrl}
                            alt={rest.nameEn}
                            className="h-6 w-6 rounded object-cover"
                          />
                        ) : (
                          <span className="text-xs font-black">
                            {rest.nameEn}
                          </span>
                        )}
                      </div>

                      <div className="relative bg-white p-2 border border-neutral-200 rounded-xl">
                        <div
                          className="w-40 h-40 [&>svg]:w-full [&>svg]:h-full"
                          dangerouslySetInnerHTML={{ __html: t.qrSvg }}
                        />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="h-9 w-9 rounded-full bg-[#FACC15] text-[#000000] border-2 border-black font-black text-sm flex items-center justify-center">
                            {t.tableNumber}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <p className="font-bold text-sm">{rest.nameEn}</p>
                        <p className="text-[11px] text-neutral-600">
                          Table {t.tableNumber} • Scan to order
                        </p>
                      </div>

                      <div className="flex flex-wrap justify-center gap-2 print:hidden">
                        {t.qrToken ? (
                          <Link
                            href={`/t/${t.qrToken}`}
                            className="px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#000000] text-xs font-bold"
                          >
                            Open Menu
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            void patchShop(
                              { regenerateQrTableId: t.id },
                              `Table ${t.tableNumber} QR regenerated (old QR revoked).`
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold cursor-pointer"
                        >
                          Regenerate QR
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            {tab === "details" ? (
              <Card theme="staff" className="max-w-xl space-y-4">
                <h2 className="text-base font-bold text-[#FACC15]">
                  Shop Identity &amp; Logo
                </h2>

                <div className="flex items-center gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                  <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/tycoo-ai-logo.png"
                      alt="Tycoo AI"
                      className="h-7 w-auto object-contain"
                    />
                    <span className="text-neutral-300 font-bold">×</span>
                    {rest.shopLogoUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={rest.shopLogoUrl}
                        alt={rest.nameEn}
                        className="h-8 w-8 rounded object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-black">
                        No logo
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-white">
                      Upload Shop Logo
                    </p>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoChange}
                      className="text-xs text-neutral-300 file:mr-2 file:rounded-lg file:border-0 file:bg-[#FACC15] file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-black"
                    />
                  </div>
                </div>

                <Input
                  theme="staff"
                  label="Shop Name (English)"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                />
                <Input
                  theme="staff"
                  label="Shop Name (Tamil)"
                  value={nameTa}
                  onChange={(e) => setNameTa(e.target.value)}
                />
                <Input
                  theme="staff"
                  label="Legal Name"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
                <Input
                  theme="staff"
                  label="Address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
                <Input
                  theme="staff"
                  label="GSTIN"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                />
                <Button
                  theme="staff"
                  onClick={() =>
                    void patchShop(
                      { nameEn, nameTa, legalName, address, gstin },
                      "Shop details saved!"
                    )
                  }
                >
                  Save Shop Details
                </Button>
              </Card>
            ) : null}

            {tab === "staff" ? (
              <Card theme="staff" className="space-y-3">
                <h2 className="text-base font-bold text-[#FACC15]">
                  Shop Admin &amp; Staff Accounts
                </h2>
                <p className="text-xs text-neutral-400">
                  The Shop Admin (`RESTAURANT_ADMIN`) logs in to manage their
                  own Cashier, Waiter, and Kitchen logins.
                </p>
                <div className="divide-y divide-neutral-800">
                  {staff.map((u) => (
                    <div
                      key={u.id}
                      className="py-2.5 flex items-center justify-between text-sm"
                    >
                      <div>
                        <p className="font-semibold">{u.name}</p>
                        <p className="text-xs text-neutral-400">{u.email}</p>
                      </div>
                      <StatusBadge
                        theme="staff"
                        label={u.role}
                        emphasis={
                          u.role === "RESTAURANT_ADMIN"
                            ? "highlight"
                            : "neutral"
                        }
                      />
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            {tab === "audit" ? (
              <Card theme="staff" className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-800 text-neutral-400">
                      <th className="py-2 pr-4">Action</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 pr-4">Entity</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((a) => (
                      <tr
                        key={a.id}
                        className="border-b border-neutral-900 last:border-b-0"
                      >
                        <td className="py-2 pr-4 font-bold text-[#FACC15]">
                          {a.action}
                        </td>
                        <td className="py-2 pr-4">{a.actorRole}</td>
                        <td className="py-2 pr-4 text-neutral-300">
                          {a.entityType}
                        </td>
                        <td className="py-2 text-neutral-400 tabular-nums">
                          {new Date(a.createdAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
