import React from "react";
import type { ThemeMode } from "./types";

export interface SoldOutOverlayProps {
  soldOut: boolean;
  label?: string;
  theme?: ThemeMode;
  children: React.ReactNode;
}

export function SoldOutOverlay({
  soldOut,
  label = "Sold Out",
  theme = "customer",
  children,
}: SoldOutOverlayProps) {
  if (!soldOut) {
    return <>{children}</>;
  }

  const isStaff = theme === "staff";

  return (
    <div
      className={[
        "rounded-2xl border p-4 flex flex-col gap-2.5 select-none",
        isStaff
          ? "bg-neutral-900 border-neutral-800 text-neutral-200"
          : "bg-neutral-100 border-neutral-300 text-neutral-800",
      ].join(" ")}
    >
      <div className="pointer-events-none">{children}</div>
      <div aria-live="polite" className="flex items-center">
        <span
          className={[
            "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase border",
            isStaff
              ? "bg-black text-white border-neutral-600"
              : "bg-black text-white border-black",
          ].join(" ")}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
