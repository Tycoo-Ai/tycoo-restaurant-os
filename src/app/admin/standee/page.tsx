"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { StaffNav } from "@/components/StaffNav";

interface TableQrItem {
  id: string;
  tableNumber: number;
  qrSvg: string;
}

export default function PrintableStandeePage() {
  const [restaurantName, setRestaurantName] = useState("Tycoo Dining");
  const [tables, setTables] = useState<TableQrItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/tables")
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) {
          setError(
            json.error?.message || "Please sign in to print QR standees."
          );
          return;
        }
        setRestaurantName(json.data.restaurantName);
        setTables(json.data.tables);
      })
      .catch(() => setError("Could not load tables."));
  }, []);

  return (
    <div className="min-h-screen bg-black text-white print:bg-white print:text-black">
      <div className="print:hidden">
        <StaffNav title="Printable QR Standees (A5 / A6)" />
      </div>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <p className="text-xs text-neutral-400">
            High-contrast portrait standees. Daily counter code is intentionally
            NOT printed on standees.
          </p>
          <div className="flex gap-2">
            <Link
              href="/admin"
              className="inline-flex h-9 px-3 items-center rounded-xl border border-neutral-700 text-xs font-semibold"
            >
              ← Back
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 px-4 items-center rounded-xl bg-[#FACC15] text-[#000000] text-xs font-bold cursor-pointer"
            >
              Print All Standees
            </button>
          </div>
        </div>

        {error ? <p className="text-[#DC2626] text-sm">{error}</p> : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 print:grid-cols-2">
          {tables.map((t) => (
            <article
              key={t.id}
              className="bg-white text-black rounded-3xl border-4 border-[#FACC15] p-6 flex flex-col items-center text-center gap-4 break-inside-avoid shadow-lg print:shadow-none"
            >
              <div className="space-y-1 flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tycoo-ai-logo.png"
                  alt="Tycoo AI"
                  className="h-7 w-auto object-contain"
                />
                <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                  Tycoo Dining
                </p>
                <h2 className="text-lg font-bold">{restaurantName}</h2>
              </div>

              <div className="flex flex-col items-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  Table
                </span>
                <span className="text-4xl font-black leading-none tabular-nums">
                  {t.tableNumber}
                </span>
              </div>

              <div className="relative bg-white p-2 border border-neutral-200 rounded-xl">
                <div
                  className="w-44 h-44 [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: t.qrSvg }}
                />
              </div>

              <div className="space-y-0.5">
                <p className="text-sm font-bold">
                  Scan to view menu &amp; order
                </p>
                <p className="text-xs text-neutral-700 font-medium">
                  மெனு பார்க்கவும் • ஆர்டர் செய்யவும்
                </p>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
