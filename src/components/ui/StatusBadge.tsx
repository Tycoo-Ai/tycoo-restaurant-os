import React from "react";
import type { ThemeMode } from "./types";

export interface StatusBadgeProps {
  label: string;
  emphasis?: "neutral" | "highlight" | "solid";
  theme?: ThemeMode;
}

export function StatusBadge({
  label,
  emphasis = "neutral",
  theme = "customer",
}: StatusBadgeProps) {
  const classes = (() => {
    if (emphasis === "highlight") {
      return "bg-[#FACC15] text-[#000000] border-[#FACC15]";
    }
    if (emphasis === "solid") {
      return theme === "customer"
        ? "bg-black text-white border-black"
        : "bg-white text-black border-white";
    }
    return theme === "customer"
      ? "bg-neutral-100 text-black border-neutral-300"
      : "bg-neutral-900 text-white border-neutral-700";
  })();

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold tracking-wide ${classes}`}
    >
      {label}
    </span>
  );
}
