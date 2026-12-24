"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BottomSheet,
  Button,
  Card,
  ErrorState,
  Input,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { formatInr } from "@/lib/money";

interface ShopBlock {
  id: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  gstin: string;
  shopLogoUrl: string | null;
  status: "ACTIVE" | "SUSPENDED";
  adminEmail: string | null;
  adminName: string | null;
  tableCount: number;
  openVisitCount: number;
  orderCount: number;
  revenuePaise: number;
  staffCount: number;
}

function ShopLogoBadge({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={url}
        alt={name}
        className="h-12 w-12 rounded-xl bg-white object-cover border border-neutral-700 shrink-0"
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="h-12 w-12 rounded-xl bg-white text-black font-black text-base flex items-center justify-center border border-neutral-700 shrink-0">
      {initials || "S"}
    </div>
  );
}

export default function TycooCentralPortalPage() {
  const router = useRouter();
  const [shops, setShops] = useState<ShopBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Create restaurant form
  const [nameEn, setNameEn] = useState("");
  const [nameTa, setNameTa] = useState("");
  const [legalName, setLegalName] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("00CCCCC0000C1Z0");
  const [tableCount, setTableCount] = useState("5");
  const [shopLogoUrl, setShopLogoUrl] = useState<string | null>(null);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/tycoo/restaurants");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorStatus(res.status);
        setError(
          json.error?.message ||
            (res.status === 401 || res.status === 403
              ? "Please sign in as Tycoo Owner to open the central portal."
              : "Could not load restaurants right now. Please retry.")
        );
        return;
      }
      setError(null);
      setErrorStatus(null);
      setShops(json.data.restaurants);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setShopLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/v1/tycoo/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameEn: nameEn.trim(),
          nameTa: nameTa.trim(),
          legalName: legalName.trim() || nameEn.trim(),
          address: address.trim(),
          gstin: gstin.trim(),
          tableCount: Number(tableCount) || 4,
          shopLogoUrl,
          adminName: adminName.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setToast(json.error?.message || "Could not create restaurant.");
        return;
      }
      setCreateOpen(false);
      setNameEn("");
      setNameTa("");
      setLegalName("");
      setAddress("");
      setAdminName("");
      setAdminEmail("");
      setAdminPassword("");
      setShopLogoUrl(null);
      setToast(
        `Created "${json.data.restaurant.nameEn}" with tables, QRs & Shop Admin login!`
      );
      window.setTimeout(() => setToast(null), 4000);
      await load();
      router.push(`/tycoo/restaurants/${json.data.restaurant.id}`);
    } finally {
      setCreating(false);
    }
  }

  const totalTables = shops.reduce((s, r) => s + r.tableCount, 0);
  const totalOrders = shops.reduce((s, r) => s + r.orderCount, 0);
  const totalRevenue = shops.reduce((s, r) => s + r.revenuePaise, 0);

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="border-b border-neutral-800 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/tycoo-ai-logo-dark.png"
                alt="Tycoo AI"
                className="h-10 w-auto object-contain"
              />
            </Link>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#FACC15]">
                Central Multi-Restaurant SaaS Portal
              </p>
              <h1 className="text-lg font-bold leading-tight">
                Tycoo Dining — All Restaurants
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-lg border border-neutral-700 text-xs font-semibold text-neutral-300 hover:text-white"
            >
              Demo Shop Admin
            </Link>
            <Button theme="staff" size="sm" onClick={() => setCreateOpen(true)}>
              + Add Restaurant
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton theme="staff" className="h-44 w-full" />
            <Skeleton theme="staff" className="h-44 w-full" />
          </div>
        ) : error ? (
          <div className="max-w-md space-y-3">
            <ErrorState
              theme="staff"
              title={
                errorStatus === 401 || errorStatus === 403
                  ? "Tycoo Owner Login Required"
                  : "Unable to Load Restaurants"
              }
              message={error}
            />
            {errorStatus === 401 || errorStatus === 403 ? (
              <Link
                href="/staff/login"
                className="inline-flex h-10 px-4 items-center rounded-xl bg-[#FACC15] text-[#000000] text-sm font-semibold"
              >
                Sign In as Tycoo Owner
              </Link>
            ) : (
              <Button theme="staff" size="sm" onClick={() => void load()}>
                Retry
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Platform KPIs */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card theme="staff">
                <p className="text-xs text-neutral-400">Restaurants (Blocks)</p>
                <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                  {shops.length}
                </p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">Total Tables / QRs</p>
                <p className="text-2xl font-bold tabular-nums">{totalTables}</p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">Total Orders</p>
                <p className="text-2xl font-bold tabular-nums">{totalOrders}</p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">
                  Platform Closed Revenue
                </p>
                <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                  {formatInr(totalRevenue)}
                </p>
              </Card>
            </section>

            {/* One Block per Restaurant */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Select a Restaurant Block to Manage Logo, QRs &amp; Admin
                  Login
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {shops.map((shop) => (
                  <Link
                    key={shop.id}
                    href={`/tycoo/restaurants/${shop.id}`}
                    className="group rounded-2xl border border-neutral-800 bg-neutral-950 p-5 flex flex-col gap-4 hover:border-[#FACC15] tycoo-transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ShopLogoBadge
                          name={shop.nameEn}
                          url={shop.shopLogoUrl}
                        />
                        <div className="min-w-0">
                          <h3 className="font-bold text-base text-white group-hover:text-[#FACC15] truncate">
                            {shop.nameEn}
                          </h3>
                          <p className="text-xs text-neutral-400 truncate">
                            {shop.nameTa}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        theme="staff"
                        label={shop.status}
                        emphasis={
                          shop.status === "ACTIVE" ? "highlight" : "neutral"
                        }
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-y border-neutral-800 py-3 text-center">
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">
                          Tables / QRs
                        </p>
                        <p className="text-base font-bold tabular-nums">
                          {shop.tableCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">
                          Orders
                        </p>
                        <p className="text-base font-bold tabular-nums">
                          {shop.orderCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">
                          Staff
                        </p>
                        <p className="text-base font-bold tabular-nums">
                          {shop.staffCount}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <p className="text-neutral-400 truncate">
                        Shop Admin:{" "}
                        <span className="text-white font-medium">
                          {shop.adminEmail || "Not assigned"}
                        </span>
                      </p>
                      <p className="text-neutral-400 truncate">
                        GSTIN: {shop.gstin}
                      </p>
                    </div>

                    <div className="mt-auto pt-1 flex items-center justify-between text-xs font-bold text-[#FACC15]">
                      <span>Open Shop Block &amp; QRs →</span>
                      <span className="text-[10px] text-neutral-500">
                        ID: {shop.slug}
                      </span>
                    </div>
                  </Link>
                ))}

                {/* + Add New Restaurant Block */}
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="rounded-2xl border-2 border-dashed border-neutral-800 bg-neutral-950/60 p-6 flex flex-col items-center justify-center text-center gap-2 hover:border-[#FACC15] tycoo-transition cursor-pointer min-h-[220px]"
                >
                  <span className="h-12 w-12 rounded-full bg-[#FACC15] text-[#000000] text-2xl font-bold flex items-center justify-center">
                    +
                  </span>
                  <span className="font-bold text-white">
                    Add New Restaurant
                  </span>
                  <span className="text-xs text-neutral-400 max-w-xs">
                    Upload shop logo, set table count to auto-generate QRs, and
                    issue Shop Admin login
                  </span>
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Create Restaurant Modal */}
      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Restaurant Block"
        theme="staff"
      >
        <form
          onSubmit={handleCreateShop}
          className="space-y-3 max-h-[75vh] overflow-y-auto pr-1"
        >
          <Input
            theme="staff"
            label="Shop Name (English)"
            placeholder="e.g. Saravana Bhavan"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            required
          />
          <Input
            theme="staff"
            label="Shop Name (Tamil)"
            placeholder="எ.கா. சரவண பவன்"
            value={nameTa}
            onChange={(e) => setNameTa(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              theme="staff"
              label="Legal Name"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
            />
            <Input
              theme="staff"
              label="GSTIN"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
            />
          </div>
          <Input
            theme="staff"
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3 items-end">
            <Input
              theme="staff"
              label="Table Count (auto-generates QRs)"
              type="number"
              min="1"
              max="100"
              value={tableCount}
              onChange={(e) => setTableCount(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-white">
                Shop Logo
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="text-xs text-neutral-300 file:mr-2 file:rounded-lg file:border-0 file:bg-[#FACC15] file:px-2.5 file:py-1.5 file:text-xs file:font-bold file:text-black"
              />
            </div>
          </div>

          <div className="border-t border-neutral-800 pt-3 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FACC15]">
              Shop Admin Login (they can create Cashier / Waiter / Kitchen)
            </p>
            <Input
              theme="staff"
              label="Admin Name"
              placeholder="e.g. Raja Owner"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              required
            />
            <Input
              theme="staff"
              label="Admin Email"
              type="email"
              placeholder="admin@saravana.local"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              required
            />
            <Input
              theme="staff"
              label="Admin Password (min 6 chars)"
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              required
            />
          </div>

          <Button type="submit" theme="staff" fullWidth loading={creating}>
            Create Restaurant, Generate QRs &amp; Admin Login
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
