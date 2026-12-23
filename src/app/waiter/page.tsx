"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

interface WaiterOverview {
  counterCode: string;
  tables: Array<{
    id: string;
    tableNumber: number;
    occupied: boolean;
    openGroupCount: number;
  }>;
  calls: Array<{
    id: string;
    tableNumber: number;
    groupNumber: number;
    callType: string;
    status: string;
  }>;
  readyOrders: Array<{
    id: string;
    orderNumber: number;
    tableNumber: number;
    groupNumber: number;
  }>;
}

export default function WaiterPage() {
  const [data, setData] = useState<WaiterOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/waiter/overview");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Please sign in as Waiter/Admin.");
        return;
      }
      setError(null);
      setData(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(id);
  }, [load]);

  async function updateCall(id: string, status: "ACKNOWLEDGED" | "RESOLVED") {
    await fetch(`/api/v1/waiter/calls/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    void load();
  }

  async function markServed(orderId: string) {
    await fetch(`/api/v1/kitchen/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "SERVED" }),
    });
    void load();
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Waiter Station" />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {loading ? (
          <Skeleton theme="staff" className="h-48 w-full" />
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
        ) : data ? (
          <>
            <Card
              theme="staff"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs uppercase tracking-wider text-neutral-400">
                  Today&apos;s Daily Counter Code (auto-rotates 4:00 AM)
                </p>
                <p className="text-2xl font-bold text-[#FACC15] tracking-widest tabular-nums">
                  {data.counterCode}
                </p>
              </div>
              <StatusBadge
                theme="staff"
                label="Share only with guests inside restaurant"
              />
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Open Waiter &amp; Bill Calls ({data.calls.length})
                </h2>
                {data.calls.length === 0 ? (
                  <EmptyState theme="staff" title="No pending calls" />
                ) : (
                  <div className="space-y-3">
                    {data.calls.map((c) => (
                      <Card
                        key={c.id}
                        theme="staff"
                        className="flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold">
                            Table {c.tableNumber} • Group {c.groupNumber}
                          </p>
                          <p className="text-xs text-[#FACC15] font-semibold">
                            {c.callType}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {c.status === "OPEN" ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              theme="staff"
                              onClick={() =>
                                void updateCall(c.id, "ACKNOWLEDGED")
                              }
                            >
                              Acknowledge
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            theme="staff"
                            onClick={() => void updateCall(c.id, "RESOLVED")}
                          >
                            Resolve
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Ready to Serve ({data.readyOrders.length})
                </h2>
                {data.readyOrders.length === 0 ? (
                  <EmptyState
                    theme="staff"
                    title="No orders waiting to serve"
                  />
                ) : (
                  <div className="space-y-3">
                    {data.readyOrders.map((o) => (
                      <Card
                        key={o.id}
                        theme="staff"
                        className="flex items-center justify-between"
                      >
                        <div>
                          <p className="font-bold">Order #{o.orderNumber}</p>
                          <p className="text-xs text-neutral-400">
                            Table {o.tableNumber} • Group {o.groupNumber}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          theme="staff"
                          onClick={() => void markServed(o.id)}
                        >
                          Mark Served
                        </Button>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                Table Floor Status
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {data.tables.map((t) => (
                  <Card
                    key={t.id}
                    theme="staff"
                    className={`text-center space-y-1.5 ${
                      t.occupied ? "border-[#FACC15]" : "border-neutral-800"
                    }`}
                  >
                    <p className="text-lg font-bold">T{t.tableNumber}</p>
                    <StatusBadge
                      theme="staff"
                      label={t.occupied ? `${t.openGroupCount} Group` : "FREE"}
                      emphasis={t.occupied ? "highlight" : "neutral"}
                    />
                  </Card>
                ))}
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
