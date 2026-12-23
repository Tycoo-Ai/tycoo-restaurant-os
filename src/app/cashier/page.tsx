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
  Toast,
} from "@/components/ui";
import { formatInr } from "@/lib/money";

interface OpenGroupBill {
  diningGroupId: string;
  groupNumber: number;
  tableNumber: number;
  joinCode: string;
  billStatus: string;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  serviceChargePaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
}

interface ClosedBill {
  id: string;
  invoiceNumber: string | null;
  grandTotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  roundOffPaise: number;
  closedAt: string | null;
}

interface BillingResponse {
  restaurant: {
    legalName: string;
    address: string;
    gstin: string;
    gstRateBps: number;
    serviceChargeEnabled: boolean;
    counterCode: string;
  };
  openGroups: OpenGroupBill[];
  closedBills: ClosedBill[];
}

export default function CashierPage() {
  const [data, setData] = useState<BillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<"UPI" | "CASH" | "CARD">("UPI");
  const [splitMap, setSplitMap] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/billing/open");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Please sign in as Cashier/Admin.");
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
    const id = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(id);
  }, [load]);

  async function regenerateCounterCode() {
    const res = await fetch("/api/v1/counter-code/regenerate", {
      method: "POST",
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setToast(
        `New counter code: ${json.data.counterCode} (old code invalidated)`
      );
      window.setTimeout(() => setToast(null), 3500);
      void load();
    }
  }

  async function closeBill(g: OpenGroupBill) {
    const idempotencyKey = `close-${g.diningGroupId}-${Date.now()}`;
    const res = await fetch("/api/v1/billing/close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        diningGroupId: g.diningGroupId,
        paymentMethod: method,
        amountPaise: Math.max(g.grandTotalPaise, 100),
        idempotencyKey,
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setToast(`Bill closed • Invoice ${json.data.bill.invoiceNumber}`);
      window.setTimeout(() => setToast(null), 3500);
      void load();
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Cashier & GST Billing" />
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
        ) : data ? (
          <>
            <Card
              theme="staff"
              className="flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs text-neutral-400">
                  {data.restaurant.legalName} • GSTIN: {data.restaurant.gstin}
                </p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-sm text-neutral-300">
                    Daily Counter Code:
                  </span>
                  <span className="text-xl font-bold text-[#FACC15] tracking-widest tabular-nums">
                    {data.restaurant.counterCode}
                  </span>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                theme="staff"
                onClick={regenerateCounterCode}
              >
                Regenerate Counter Code
              </Button>
            </Card>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Open Dining Group Bills ({data.openGroups.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  {(["UPI", "CASH", "CARD"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        method === m
                          ? "bg-[#FACC15] text-[#000000]"
                          : "bg-neutral-900 text-white border border-neutral-700"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {data.openGroups.length === 0 ? (
                <EmptyState theme="staff" title="No open bills right now" />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.openGroups.map((g) => {
                    const splitWays = splitMap[g.diningGroupId] ?? 1;
                    const perPersonPaise = Math.ceil(
                      g.grandTotalPaise / splitWays
                    );
                    return (
                      <Card
                        key={g.diningGroupId}
                        theme="staff"
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-bold text-lg">
                              Table {g.tableNumber} • Group {g.groupNumber}
                            </h3>
                            <p className="text-xs text-neutral-400">
                              Join code: {g.joinCode}
                            </p>
                          </div>
                          <StatusBadge
                            theme="staff"
                            label={g.billStatus}
                            emphasis={
                              g.billStatus === "BILL_REQUESTED"
                                ? "highlight"
                                : "neutral"
                            }
                          />
                        </div>

                        <div className="border-t border-neutral-800 pt-2 space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span className="text-neutral-400">Subtotal</span>
                            <span className="tabular-nums">
                              {formatInr(g.subtotalPaise)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-400">
                              CGST (2.5%)
                            </span>
                            <span className="tabular-nums">
                              {formatInr(g.cgstPaise)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-400">
                              SGST (2.5%)
                            </span>
                            <span className="tabular-nums">
                              {formatInr(g.sgstPaise)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-400">
                              Service Charge (OFF)
                            </span>
                            <span className="tabular-nums">
                              {formatInr(g.serviceChargePaise)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-neutral-400">Round-off</span>
                            <span className="tabular-nums">
                              {formatInr(g.roundOffPaise)}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-base pt-1 border-t border-neutral-800">
                            <span>Grand Total</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {formatInr(g.grandTotalPaise)}
                            </span>
                          </div>
                        </div>

                        {/* Equal Split Helper */}
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="text-neutral-400">Split:</span>
                            {[1, 2, 3, 4].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() =>
                                  setSplitMap((prev) => ({
                                    ...prev,
                                    [g.diningGroupId]: n,
                                  }))
                                }
                                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                  splitWays === n
                                    ? "bg-[#FACC15] text-[#000000]"
                                    : "bg-neutral-800 text-white"
                                }`}
                              >
                                {n}×
                              </button>
                            ))}
                          </div>
                          <span className="font-semibold tabular-nums text-white">
                            {formatInr(perPersonPaise)} / person
                          </span>
                        </div>

                        <Button
                          theme="staff"
                          fullWidth
                          onClick={() => void closeBill(g)}
                        >
                          Record {method} &amp; Close Bill
                        </Button>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            {data.closedBills.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Recent Closed GST Invoices
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {data.closedBills.map((b) => (
                    <Card key={b.id} theme="staff" className="space-y-2">
                      <div>
                        <p className="font-bold text-[#FACC15]">
                          {b.invoiceNumber}
                        </p>
                        <p className="text-sm tabular-nums">
                          {formatInr(b.grandTotalPaise)}
                        </p>
                        <p className="text-xs text-neutral-400">
                          CGST {formatInr(b.cgstPaise)} • SGST{" "}
                          {formatInr(b.sgstPaise)} • Round-off{" "}
                          {formatInr(b.roundOffPaise)}
                        </p>
                      </div>
                      <Link
                        href={`/invoice/${b.id}`}
                        className="inline-flex h-8 px-3 items-center rounded-lg border border-neutral-700 bg-neutral-900 text-xs font-semibold text-white hover:border-[#FACC15]"
                      >
                        View / Print GST Invoice
                      </Link>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
