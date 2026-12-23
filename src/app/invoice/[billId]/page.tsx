"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { formatInr } from "@/lib/money";

interface InvoiceData {
  supplier: {
    brand: string;
    displayNameEn: string;
    displayNameTa: string;
    legalName: string;
    address: string;
    gstin: string;
    fssaiNumber: string;
    hsnSac: string;
    gstRateBps: number;
  };
  bill: {
    id: string;
    invoiceNumber: string | null;
    subtotalPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    serviceChargePaise: number;
    roundOffPaise: number;
    grandTotalPaise: number;
    closedAt: string | null;
  };
  tableNumber: number;
  groupNumber: number;
  items: Array<{
    id: string;
    dishNameEn: string;
    dishNameTa: string;
    quantity: number;
    unitPricePaise: number;
    lineSubtotalPaise: number;
  }>;
  payments: Array<{ id: string; method: string; amountPaise: number }>;
}

export default function PrintableInvoicePage() {
  const params = useParams<{ billId: string }>();
  const [data, setData] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/v1/billing/invoice/${params.billId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) {
          setError(json.error?.message || "Invoice not found.");
          return;
        }
        setData(json.data);
      })
      .catch(() => setError("Could not load invoice."));
  }, [params.billId]);

  if (error) {
    return (
      <main className="min-h-screen bg-white text-black p-8 flex items-center justify-center">
        <p className="text-[#DC2626] font-semibold">{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="min-h-screen bg-white text-black p-8 text-center text-sm">
        Loading GST invoice...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-100 text-black p-4 sm:p-8">
      <div className="max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/cashier" className="text-sm font-semibold underline">
            ← Back to Cashier
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-xl bg-[#FACC15] text-[#000000] text-sm font-bold cursor-pointer"
          >
            Print / Save PDF
          </button>
        </div>

        <article className="bg-white border border-neutral-300 rounded-2xl p-6 space-y-4 text-sm print:border-0 print:rounded-none print:p-0">
          <header className="text-center border-b border-dashed border-neutral-400 pb-3 space-y-1 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tycoo-ai-logo.png"
              alt="Tycoo AI"
              className="h-7 w-auto object-contain mb-0.5"
            />
            <p className="text-[11px] font-bold uppercase tracking-widest">
              {data.supplier.brand} • Tax Invoice
            </p>
            <h1 className="text-xl font-bold">{data.supplier.displayNameEn}</h1>
            <p className="text-xs text-neutral-600">
              {data.supplier.displayNameTa}
            </p>
            <p className="text-xs">{data.supplier.legalName}</p>
            <p className="text-xs text-neutral-600">{data.supplier.address}</p>
            <p className="text-xs font-medium">GSTIN: {data.supplier.gstin}</p>
            <p className="text-xs text-neutral-600">
              FSSAI: {data.supplier.fssaiNumber}
            </p>
          </header>

          <div className="text-xs flex justify-between border-b border-dashed border-neutral-400 pb-2">
            <div>
              <p>
                <strong>Invoice:</strong> {data.bill.invoiceNumber}
              </p>
              <p>
                <strong>Table:</strong> {data.tableNumber} • Group{" "}
                {data.groupNumber}
              </p>
            </div>
            <div className="text-right">
              <p>
                <strong>SAC:</strong> {data.supplier.hsnSac}
              </p>
              <p>
                {data.bill.closedAt
                  ? new Date(data.bill.closedAt).toLocaleString()
                  : new Date().toLocaleString()}
              </p>
            </div>
          </div>

          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-neutral-300 text-left">
                <th className="py-1">Item (EN / TA)</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Amt</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((it) => (
                <tr key={it.id} className="border-b border-neutral-100">
                  <td className="py-1.5 pr-2">
                    <p className="font-semibold">{it.dishNameEn}</p>
                    <p className="text-[11px] text-neutral-500">
                      {it.dishNameTa}
                    </p>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {it.quantity}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {formatInr(it.lineSubtotalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-dashed border-neutral-400 pt-2 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Taxable Subtotal</span>
              <span className="tabular-nums">
                {formatInr(data.bill.subtotalPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>CGST ({(data.supplier.gstRateBps / 200).toFixed(1)}%)</span>
              <span className="tabular-nums">
                {formatInr(data.bill.cgstPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>SGST ({(data.supplier.gstRateBps / 200).toFixed(1)}%)</span>
              <span className="tabular-nums">
                {formatInr(data.bill.sgstPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Service Charge (OFF)</span>
              <span className="tabular-nums">
                {formatInr(data.bill.serviceChargePaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Round-off</span>
              <span className="tabular-nums">
                {formatInr(data.bill.roundOffPaise)}
              </span>
            </div>
            <div className="flex justify-between font-bold text-base pt-1 border-t border-neutral-300">
              <span>Grand Total</span>
              <span className="tabular-nums">
                {formatInr(data.bill.grandTotalPaise)}
              </span>
            </div>
          </div>

          <footer className="text-center text-xs text-neutral-600 border-t border-dashed border-neutral-400 pt-3 space-y-0.5">
            {data.payments.map((p) => (
              <p key={p.id} className="font-semibold text-black">
                Paid via {p.method}: {formatInr(p.amountPaise)}
              </p>
            ))}
            <p className="pt-1">Thank you for dining with us!</p>
            <p>நன்றி! மீண்டும் வருக!</p>
          </footer>
        </article>
      </div>
    </main>
  );
}
