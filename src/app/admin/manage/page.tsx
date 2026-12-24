"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";
import {
  Button,
  Card,
  DietMark,
  ErrorState,
  Input,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { formatInr } from "@/lib/money";
import type { DietaryType } from "@/components/ui/types";

interface Category {
  id: string;
  nameEn: string;
}

interface MenuItem {
  id: string;
  nameEn: string;
  nameTa: string;
  dietaryType: DietaryType;
  pricePaise: number;
  isSoldOut: boolean;
}

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}

interface RestaurantSummary {
  id: string;
  nameEn: string;
  gstin: string;
  status: "ACTIVE" | "SUSPENDED";
  tableCount: number;
  openVisitCount: number;
  orderCount: number;
}

export default function AdminManagePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add dish form
  const [dishNameEn, setDishNameEn] = useState("");
  const [dishNameTa, setDishNameTa] = useState("");
  const [dishPriceRs, setDishPriceRs] = useState("100");
  const [dishDiet, setDishDiet] = useState<DietaryType>("VEG");
  const [dishCat, setDishCat] = useState("");

  // Add staff form
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPass, setStaffPass] = useState("");
  const [staffRole, setStaffRole] = useState<"KITCHEN" | "CASHIER" | "WAITER">(
    "WAITER"
  );

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    try {
      const [mRes, sRes, rRes] = await Promise.all([
        fetch("/api/v1/admin/menu"),
        fetch("/api/v1/admin/staff"),
        fetch("/api/v1/admin/restaurants"),
      ]);
      const mJson = await mRes.json();
      if (!mRes.ok || !mJson.success) {
        setError(
          mJson.error?.message ||
            "Please sign in as Restaurant Admin or Tycoo Owner."
        );
        return;
      }
      setError(null);
      setCategories(mJson.data.categories);
      setItems(mJson.data.items);
      if (!dishCat && mJson.data.categories[0]) {
        setDishCat(mJson.data.categories[0].id);
      }

      const sJson = await sRes.json();
      if (sRes.ok && sJson.success) setStaffUsers(sJson.data.users);

      if (rRes.ok) {
        const rJson = await rRes.json();
        if (rJson.success) setRestaurants(rJson.data.restaurants);
      }
    } finally {
      setLoading(false);
    }
  }, [dishCat]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addDish(e: React.FormEvent) {
    e.preventDefault();
    const pricePaise = Math.round(Number(dishPriceRs) * 100);
    if (!Number.isInteger(pricePaise) || pricePaise < 0) {
      flash("Enter a valid rupee price.");
      return;
    }
    const res = await fetch("/api/v1/admin/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId: dishCat,
        nameEn: dishNameEn.trim(),
        nameTa: dishNameTa.trim(),
        dietaryType: dishDiet,
        mealTags: ["ALL_DAY"],
        pricePaise,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      flash(json.error?.message || "Could not add dish.");
      return;
    }
    setDishNameEn("");
    setDishNameTa("");
    flash(`Added "${json.data.nameEn}" to live menu!`);
    void load();
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/admin/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: staffName.trim(),
        email: staffEmail.trim(),
        password: staffPass,
        role: staffRole,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      flash(json.error?.message || "Could not create staff login.");
      return;
    }
    setStaffName("");
    setStaffEmail("");
    setStaffPass("");
    flash(`Created ${json.data.role} login for ${json.data.email}`);
    void load();
  }

  async function toggleRestaurantStatus(r: RestaurantSummary) {
    const next = r.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const res = await fetch("/api/v1/admin/restaurants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantId: r.id, status: next }),
    });
    if (res.ok) {
      flash(`${r.nameEn} is now ${next}`);
      void load();
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Menu, Staff & Tenants" />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <Skeleton theme="staff" className="h-52 w-full" />
        ) : error ? (
          <div className="max-w-md space-y-3">
            <ErrorState theme="staff" title="Access Required" message={error} />
            <Link
              href="/staff/login"
              className="inline-flex h-10 px-4 items-center rounded-xl bg-[#FACC15] text-[#000000] text-sm font-semibold"
            >
              Go to Staff Login
            </Link>
          </div>
        ) : (
          <>
            {/* Multi-Tenant Restaurants (Tycoo Owner Only) */}
            {restaurants.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Tycoo Tenants ({restaurants.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {restaurants.map((r) => (
                    <Card
                      key={r.id}
                      theme="staff"
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold">{r.nameEn}</h3>
                          <StatusBadge
                            theme="staff"
                            label={r.status}
                            emphasis={
                              r.status === "ACTIVE" ? "highlight" : "neutral"
                            }
                          />
                        </div>
                        <p className="text-xs text-neutral-400">
                          GSTIN: {r.gstin} • {r.tableCount} tables •{" "}
                          {r.openVisitCount} open • {r.orderCount} orders
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={
                          r.status === "ACTIVE" ? "secondary" : "primary"
                        }
                        theme="staff"
                        onClick={() => void toggleRestaurantStatus(r)}
                      >
                        {r.status === "ACTIVE" ? "Suspend" : "Activate"}
                      </Button>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Add Dish Form */}
              <Card theme="staff" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#FACC15]">
                    Add New Menu Dish
                  </h2>
                  <div className="flex items-center gap-2">
                    <a
                      href="/api/v1/admin/menu/import"
                      className="px-2.5 py-1 rounded-lg border border-neutral-700 text-[11px] font-semibold text-neutral-300 hover:border-[#FACC15] hover:text-white"
                    >
                      CSV Template
                    </a>
                    <label className="px-2.5 py-1 rounded-lg bg-neutral-800 text-[11px] font-semibold text-white hover:bg-neutral-700 cursor-pointer">
                      Import CSV
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const csv = await file.text();
                          const res = await fetch("/api/v1/admin/menu/import", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ csv }),
                          });
                          const json = await res.json();
                          if (res.ok && json.success) {
                            flash(
                              `Imported ${json.data.importedCount} dishes from CSV!`
                            );
                            void load();
                          } else {
                            flash(json.error?.message || "CSV import failed.");
                          }
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
                <form onSubmit={addDish} className="space-y-3">
                  <Input
                    theme="staff"
                    label="Dish Name (English)"
                    placeholder="e.g. Masala Dosa"
                    value={dishNameEn}
                    onChange={(e) => setDishNameEn(e.target.value)}
                    required
                  />
                  <Input
                    theme="staff"
                    label="Dish Name (Tamil)"
                    placeholder="எ.கா. மசாலா தோசை"
                    value={dishNameTa}
                    onChange={(e) => setDishNameTa(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      theme="staff"
                      label="Price (₹, GST extra)"
                      type="number"
                      min="0"
                      value={dishPriceRs}
                      onChange={(e) => setDishPriceRs(e.target.value)}
                      required
                    />
                    <div className="flex flex-col gap-1.5">
                      <label className="text-sm font-medium text-white">
                        Category
                      </label>
                      <select
                        value={dishCat}
                        onChange={(e) => setDishCat(e.target.value)}
                        className="h-11 rounded-xl bg-neutral-900 border border-neutral-700 px-3 text-sm text-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {(["VEG", "EGG", "NON_VEG"] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDishDiet(d)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                          dishDiet === d
                            ? "bg-[#FACC15] text-[#000000] border-[#FACC15]"
                            : "bg-neutral-900 text-white border-neutral-700"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <Button type="submit" theme="staff" fullWidth>
                    Add Dish to Live Menu
                  </Button>
                </form>

                <div className="border-t border-neutral-800 pt-3 space-y-2 max-h-60 overflow-y-auto">
                  {items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <div className="flex items-center gap-2">
                        <DietMark type={it.dietaryType} theme="staff" />
                        <span className="font-semibold">{it.nameEn}</span>
                      </div>
                      <span className="tabular-nums text-neutral-300">
                        {formatInr(it.pricePaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Staff Login Management */}
              <Card theme="staff" className="space-y-4">
                <h2 className="text-base font-bold text-[#FACC15]">
                  Staff Logins
                </h2>
                <form
                  onSubmit={addStaff}
                  autoComplete="off"
                  className="space-y-3"
                >
                  <Input
                    theme="staff"
                    label="Staff Name"
                    placeholder="e.g. Arun Waiter"
                    autoComplete="off"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    required
                  />
                  <Input
                    theme="staff"
                    label="Email"
                    type="email"
                    placeholder="arun@annapoorna.local"
                    autoComplete="new-email"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    required
                  />
                  <Input
                    theme="staff"
                    label="Password (min 6 chars)"
                    type="password"
                    autoComplete="new-password"
                    value={staffPass}
                    onChange={(e) => setStaffPass(e.target.value)}
                    required
                  />
                  <div className="flex gap-2">
                    {(["KITCHEN", "CASHIER", "WAITER"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setStaffRole(r)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                          staffRole === r
                            ? "bg-[#FACC15] text-[#000000] border-[#FACC15]"
                            : "bg-neutral-900 text-white border-neutral-700"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <Button type="submit" theme="staff" fullWidth>
                    Create Staff Login
                  </Button>
                </form>

                <div className="border-t border-neutral-800 pt-3 space-y-2">
                  {staffUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-neutral-900 last:border-b-0"
                    >
                      <div>
                        <p className="font-semibold text-white">{u.name}</p>
                        <p className="text-neutral-400">{u.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          theme="staff"
                          label={u.isActive ? u.role : "OFFBOARDED"}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(
                              `/api/v1/admin/staff/${u.id}`,
                              {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ isActive: !u.isActive }),
                              }
                            );
                            if (res.ok) {
                              flash(
                                `${u.name} ${!u.isActive ? "reactivated" : "deactivated"}`
                              );
                              void load();
                            }
                          }}
                          className="px-2 py-1 rounded border border-neutral-700 text-[11px] font-semibold text-neutral-300 hover:border-[#FACC15] hover:text-white cursor-pointer"
                        >
                          {u.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
