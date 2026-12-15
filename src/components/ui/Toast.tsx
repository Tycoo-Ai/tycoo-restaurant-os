import React from "react";
import type { ThemeMode } from "./types";

export interface ToastProps {
  message: string;
  variant?: "info" | "confirmed" | "error";
  theme?: ThemeMode;
  onDismiss?: () => void;
}

export function Toast({
  message,
  variant = "info",
  theme = "customer",
  onDismiss,
}: ToastProps) {
  const classes = (() => {
    if (variant === "error") {
      return "bg-[#DC2626] text-white border-[#DC2626]";
    }
    if (variant === "confirmed") {
      return "bg-[#FACC15] text-[#000000] border-[#FACC15]";
    }
    return theme === "customer"
      ? "bg-black text-white border-black"
      : "bg-neutral-900 text-white border-neutral-700";
  })();

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg tycoo-transition ${classes}`}
    >
      <span>{message}</span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="text-xs font-bold opacity-80 hover:opacity-100 cursor-pointer"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}
