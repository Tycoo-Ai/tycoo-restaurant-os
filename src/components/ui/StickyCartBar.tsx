import React from "react";
import { Button } from "./Button";

export interface StickyCartBarProps {
  itemCount: number;
  subtotalPaise: number;
  gstExclusive?: boolean;
  ctaLabel?: string;
  gstNoteLabel?: string;
  onViewCart: () => void;
}

function formatPaiseToInr(paise: number): string {
  const rupees = (paise / 100).toFixed(paise % 100 === 0 ? 0 : 2);
  return `₹${rupees}`;
}

export function StickyCartBar({
  itemCount,
  subtotalPaise,
  gstExclusive = true,
  ctaLabel = "View Cart",
  gstNoteLabel = "GST extra",
  onViewCart,
}: StickyCartBarProps) {
  if (itemCount <= 0) return null;

  return (
    <div className="w-full rounded-2xl bg-black text-white px-4 py-3 shadow-xl border border-neutral-800 flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold tabular-nums">
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
          <span className="text-neutral-400">•</span>
          <span className="text-base font-bold text-[#FACC15] tabular-nums">
            {formatPaiseToInr(subtotalPaise)}
          </span>
        </div>
        {gstExclusive ? (
          <span className="text-xs text-neutral-300">{gstNoteLabel}</span>
        ) : null}
      </div>
      <Button variant="primary" size="sm" theme="staff" onClick={onViewCart}>
        {ctaLabel}
      </Button>
    </div>
  );
}
