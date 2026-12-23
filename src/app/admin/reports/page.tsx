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
} from "@/components/ui";
import { formatInr } from "@/lib/money";

interface ReportsData {
  restaurant: { nameEn: string; nameTa: string; gstin: string };
  kpis: {
    totalRevenuePaise: number;
    totalGstPaise: number;
    totalOrders: number;
    closedBillCount: number;
    avgOrderValuePaise: number;
    soldOutCount: number;
    delayedOrderCount: number;
    exceptionCount: number;
  };
  topDishes: Array<{
    nameEn: string;
    nameTa: string;
    qty: number;
    revenuePaise: number;
  }>;
  byMethod: Record<string, number>;
  exceptions: Array<{
    id: string;
    action: string;
    actorRole: string;
    createdAt: string;
  }>;
  aiAnswer: string | null;
}

export default function AdminReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [question, setQuestion] = useState("");
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q = "") => {
    try {
      const url = q
        ? `/api/v1/admin/reports?q=${encodeURIComponent(q)}`
        : "/api/v1/admin/reports";
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Please sign in as Admin/Cashier.");
        return;
      }
      setError(null);
      setData(json.data);
      if (q && json.data.aiAnswer) setAiReply(json.data.aiAnswer);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function askAi(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    await load(question.trim());
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title="Owner Analytics & Exceptions" />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">{data.restaurant.nameEn}</h2>
                <p className="text-xs text-neutral-400">
                  GSTIN: {data.restaurant.gstin}
                </p>
              </div>
              <a
                href="/api/v1/admin/reports/csv"
                className="inline-flex h-9 px-4 items-center rounded-xl bg-[#FACC15] text-[#000000] text-xs font-bold"
              >
                Export Orders CSV
              </a>
            </div>

            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card theme="staff">
                <p className="text-xs text-neutral-400">Closed Revenue</p>
                <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                  {formatInr(data.kpis.totalRevenuePaise)}
                </p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">GST Collected</p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(data.kpis.totalGstPaise)}
                </p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">Avg Order Value</p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatInr(data.kpis.avgOrderValuePaise)}
                </p>
              </Card>
              <Card theme="staff">
                <p className="text-xs text-neutral-400">
                  Sold-Out / Exceptions
                </p>
                <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                  {data.kpis.soldOutCount} / {data.kpis.exceptionCount}
                </p>
              </Card>
            </section>

            {/* Zero-Hallucination Live-Data AI Owner Analyst */}
            <Card theme="staff" className="space-y-3 border-[#FACC15]">
              <div className="flex items-center gap-2">
                <StatusBadge
                  theme="staff"
                  label="Tycoo AI Analyst"
                  emphasis="highlight"
                />
                <span className="text-xs text-neutral-400">
                  Grounded in live database records — zero hallucination
                </span>
              </div>
              <form
                onSubmit={askAi}
                className="flex flex-wrap sm:flex-nowrap gap-2"
              >
                <Input
                  theme="staff"
                  placeholder="Ask: What is today's revenue? Which items are sold out? GST collected?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
                <Button type="submit" theme="staff">
                  Ask
                </Button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Today's revenue",
                  "GST collected",
                  "Sold out items",
                  "Top dishes",
                  "Any exceptions?",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setQuestion(prompt);
                      void load(prompt);
                    }}
                    className="px-2.5 py-1 rounded-full border border-neutral-700 text-[11px] text-neutral-300 hover:border-[#FACC15] hover:text-white cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              {aiReply ? (
                <div className="rounded-xl bg-neutral-900 border border-neutral-800 p-3 text-sm text-white">
                  {aiReply}
                </div>
              ) : null}
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card theme="staff" className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Top Dishes (Exact Snapshots)
                </h3>
                {data.topDishes.length === 0 ? (
                  <p className="text-xs text-neutral-500">No orders yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.topDishes.map((d) => (
                      <div
                        key={d.nameEn}
                        className="flex items-center justify-between text-sm border-b border-neutral-900 pb-1.5 last:border-b-0"
                      >
                        <div>
                          <p className="font-semibold">{d.nameEn}</p>
                          <p className="text-xs text-neutral-400">{d.nameTa}</p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-bold text-[#FACC15]">
                            {d.qty} sold
                          </p>
                          <p className="text-xs text-neutral-400">
                            {formatInr(d.revenuePaise)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card theme="staff" className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Live Exception &amp; Fraud-Watch Feed
                </h3>
                {data.exceptions.length === 0 ? (
                  <p className="text-xs text-neutral-500">
                    No watched exception events yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.exceptions.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-center justify-between text-xs border-b border-neutral-900 pb-1.5 last:border-b-0"
                      >
                        <span className="font-bold text-[#FACC15]">
                          {e.action}
                        </span>
                        <span className="text-neutral-300">{e.actorRole}</span>
                        <span className="text-neutral-500 tabular-nums">
                          {new Date(e.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}
