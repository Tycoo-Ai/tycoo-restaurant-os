"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";
import {
  Button,
  Card,
  DietMark,
  EmptyState,
  ErrorState,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import type { DietaryType } from "@/components/ui/types";

interface KitchenOrder {
  id: string;
  orderNumber: number;
  tableNumber: number;
  groupNumber: number;
  status: string;
  placedAt: string;
  items: Array<{
    id: string;
    dishNameEn: string;
    dishNameTa: string;
    quantity: number;
    dietaryType: DietaryType;
    notes: string;
  }>;
}

interface MenuItem {
  id: string;
  nameEn: string;
  dietaryType: DietaryType;
  isSoldOut: boolean;
}

function formatElapsed(iso: string): string {
  const mins = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  );
  if (mins === 0) return "Just now";
  return `${mins}m ago`;
}

export default function KitchenPage() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/kitchen/orders");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Please sign in as Kitchen/Admin.");
        return;
      }
      setError(null);
      setOrders(json.data.orders);
      setMenuItems(json.data.menuItems);
    } catch {
      setError("Live updates paused — retrying automatically.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(id);
  }, [load]);

  async function updateStatus(
    orderId: string,
    status: "PREPARING" | "READY" | "SERVED"
  ) {
    const res = await fetch(`/api/v1/kitchen/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setToast(`Order moved to ${status}`);
      window.setTimeout(() => setToast(null), 2500);
      void load();
    }
  }

  async function toggleSoldOut(item: MenuItem) {
    const res = await fetch(`/api/v1/menu/${item.id}/sold-out`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isSoldOut: !item.isSoldOut }),
    });
    if (res.ok) {
      setToast(
        `${item.nameEn} marked ${!item.isSoldOut ? "SOLD OUT" : "AVAILABLE"}`
      );
      window.setTimeout(() => setToast(null), 2500);
      void load();
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Kitchen Display (KDS)" />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Skeleton theme="staff" className="h-44 w-full" />
            <Skeleton theme="staff" className="h-44 w-full" />
            <Skeleton theme="staff" className="h-44 w-full" />
          </div>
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Active Dual-Language Tickets ({orders.length})
                </h2>
                <StatusBadge theme="staff" label="Live Polling • 3s" />
              </div>

              {orders.length === 0 ? (
                <EmptyState
                  theme="staff"
                  title="All caught up"
                  description="No active kitchen orders right now."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {orders.map((ord) => (
                    <Card key={ord.id} theme="staff" className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-lg font-bold">
                            #{ord.orderNumber}
                          </span>
                          <span className="ml-2 text-xs text-neutral-400">
                            T{ord.tableNumber} • G{ord.groupNumber} •{" "}
                            {formatElapsed(ord.placedAt)}
                          </span>
                        </div>
                        <StatusBadge
                          theme="staff"
                          label={ord.status}
                          emphasis={
                            ord.status === "PREPARING"
                              ? "highlight"
                              : ord.status === "READY"
                                ? "solid"
                                : "neutral"
                          }
                        />
                      </div>

                      <div className="space-y-2 border-t border-neutral-800 pt-2">
                        {ord.items.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-start gap-2 text-sm"
                          >
                            <span className="font-bold text-[#FACC15] tabular-nums shrink-0">
                              {it.quantity}×
                            </span>
                            <DietMark type={it.dietaryType} theme="staff" />
                            <div className="min-w-0">
                              <p className="font-semibold leading-tight">
                                {it.dishNameEn}
                              </p>
                              {it.dishNameTa ? (
                                <p className="text-xs text-neutral-400">
                                  {it.dishNameTa}
                                </p>
                              ) : null}
                              {it.notes ? (
                                <p className="text-xs text-[#FACC15] font-medium mt-0.5">
                                  Note: {it.notes}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-1">
                        {ord.status === "PLACED" ? (
                          <Button
                            size="sm"
                            theme="staff"
                            fullWidth
                            onClick={() =>
                              void updateStatus(ord.id, "PREPARING")
                            }
                          >
                            Start Preparing
                          </Button>
                        ) : null}
                        {ord.status === "PREPARING" ? (
                          <Button
                            size="sm"
                            theme="staff"
                            fullWidth
                            onClick={() => void updateStatus(ord.id, "READY")}
                          >
                            Mark Ready
                          </Button>
                        ) : null}
                        {ord.status === "READY" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            theme="staff"
                            fullWidth
                            onClick={() => void updateStatus(ord.id, "SERVED")}
                          >
                            Mark Served
                          </Button>
                        ) : null}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            <aside className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                Sold-Out Manager (Live Sync)
              </h2>
              <Card theme="staff" className="space-y-2">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-neutral-800 last:border-b-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <DietMark type={item.dietaryType} theme="staff" />
                      <span
                        className={`text-xs truncate ${
                          item.isSoldOut
                            ? "line-through text-neutral-500"
                            : "text-white"
                        }`}
                      >
                        {item.nameEn}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleSoldOut(item)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer ${
                        item.isSoldOut
                          ? "bg-[#FACC15] text-[#000000]"
                          : "bg-neutral-800 text-white hover:bg-neutral-700"
                      }`}
                    >
                      {item.isSoldOut ? "Mark Available" : "Sold Out"}
                    </button>
                  </div>
                ))}
              </Card>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
