"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";
import {
  Button,
  Card,
  ErrorState,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { formatInr } from "@/lib/money";

interface TableQrItem {
  id: string;
  tableNumber: number;
  label: string;
  occupied: boolean;
  qrToken: string | null;
  qrUrl: string;
  qrSvg: string;
}

interface AuditEntry {
  id: string;
  actorRole: string;
  action: string;
  entityType: string;
  createdAt: string;
}

export default function AdminPage() {
  const [role, setRole] = useState<string>("");
  const [tables, setTables] = useState<TableQrItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [stats, setStats] = useState<{
    tableCount: number;
    openVisitCount: number;
    orderCount: number;
    totalRevenuePaise?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [ovRes, tbRes] = await Promise.all([
        fetch("/api/v1/admin/overview"),
        fetch("/api/v1/admin/tables"),
      ]);
      const ovJson = await ovRes.json();
      const tbJson = await tbRes.json();
      if (!ovRes.ok || !ovJson.success) {
        setError(
          ovJson.error?.message ||
            "Please sign in as Restaurant Admin or Tycoo Owner."
        );
        return;
      }
      setError(null);
      setRole(ovJson.data.role);
      setAuditLogs(ovJson.data.auditLogs ?? []);
      if (ovJson.data.stats) {
        setStats(ovJson.data.stats);
      } else if (ovJson.data.restaurants?.[0]) {
        const r = ovJson.data.restaurants[0];
        setStats({
          tableCount: r.tableCount,
          openVisitCount: r.openVisitCount,
          orderCount: r.orderCount,
        });
      }
      if (tbRes.ok && tbJson.success) {
        setTables(tbJson.data.tables);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function regenerateQr(tableId: string) {
    const res = await fetch("/api/v1/admin/qr/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setToast(
        json.error?.message ||
          "Only Tycoo Owner/Support can regenerate QR codes."
      );
      return;
    }
    setToast("QR regenerated — old QR token revoked immediately.");
    window.setTimeout(() => setToast(null), 3500);
    void load();
  }

  const isTycoo = role === "TYCOO_OWNER" || role === "TYCOO_SUPPORT";

  return (
    <div className="min-h-screen bg-black text-white">
      <StaffNav title={isTycoo ? "Tycoo Control Centre" : "Restaurant Admin"} />
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {toast ? (
          <Toast theme="staff" variant="confirmed" message={toast} />
        ) : null}

        {loading ? (
          <Skeleton theme="staff" className="h-56 w-full" />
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
            {stats ? (
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card theme="staff">
                  <p className="text-xs text-neutral-400">Active Tables</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {stats.tableCount}
                  </p>
                </Card>
                <Card theme="staff">
                  <p className="text-xs text-neutral-400">Open Visits</p>
                  <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                    {stats.openVisitCount}
                  </p>
                </Card>
                <Card theme="staff">
                  <p className="text-xs text-neutral-400">Total Orders</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {stats.orderCount}
                  </p>
                </Card>
                <Card theme="staff">
                  <p className="text-xs text-neutral-400">Closed Revenue</p>
                  <p className="text-2xl font-bold text-[#FACC15] tabular-nums">
                    {formatInr(stats.totalRevenuePaise ?? 0)}
                  </p>
                </Card>
              </section>
            ) : null}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                  Table QR Cards (Table Number in Centre)
                </h2>
                <StatusBadge
                  theme="staff"
                  label={
                    isTycoo
                      ? "Tycoo Mode: QR Edit Enabled"
                      : "Read-only QR (Tycoo-only)"
                  }
                  emphasis={isTycoo ? "highlight" : "neutral"}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {tables.map((t) => (
                  <Card
                    key={t.id}
                    theme="staff"
                    className="space-y-3 flex flex-col items-center"
                  >
                    <div className="w-full flex items-center justify-between">
                      <span className="font-bold">Table {t.tableNumber}</span>
                      <StatusBadge
                        theme="staff"
                        label={t.occupied ? "OCCUPIED" : "FREE"}
                        emphasis={t.occupied ? "highlight" : "neutral"}
                      />
                    </div>

                    {/* Printable QR Card with table number badge in centre */}
                    <div className="relative bg-white p-3 rounded-2xl">
                      <div
                        className="w-40 h-40 [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: t.qrSvg }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="h-9 w-9 rounded-full bg-[#FACC15] text-[#000000] border-2 border-black font-bold text-sm flex items-center justify-center shadow">
                          {t.tableNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-center gap-2 w-full">
                      {t.qrToken ? (
                        <Link
                          href={`/t/${t.qrToken}`}
                          className="inline-flex h-9 px-3 items-center rounded-lg bg-[#FACC15] text-[#000000] text-xs font-bold"
                        >
                          Open Customer Menu
                        </Link>
                      ) : null}
                      {isTycoo ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          theme="staff"
                          onClick={() => void regenerateQr(t.id)}
                        >
                          Regenerate QR
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">
                Immutable Audit Log ({auditLogs.length})
              </h2>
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
                        <td className="py-2 pr-4 font-semibold text-[#FACC15]">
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
            </section>
          </>
        )}
      </main>
    </div>
  );
}
