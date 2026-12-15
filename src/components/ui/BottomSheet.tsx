"use client";

import React, { useEffect } from "react";
import type { ThemeMode } from "./types";

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  theme?: ThemeMode;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  theme = "customer",
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isStaff = theme === "staff";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ?? "Sheet"}
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
    >
      <button
        type="button"
        aria-label="Close sheet"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 tycoo-transition cursor-default"
      />
      <div
        className={[
          "relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-2xl p-5 shadow-xl tycoo-transition border",
          isStaff
            ? "bg-neutral-950 text-white border-neutral-800"
            : "bg-white text-black border-neutral-200",
        ].join(" ")}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-300 sm:hidden" />
        <div className="flex items-center justify-between gap-3 mb-4">
          {title ? <h2 className="text-lg font-bold">{title}</h2> : <span />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`h-8 w-8 rounded-full inline-flex items-center justify-center text-sm font-bold tycoo-transition cursor-pointer ${
              isStaff
                ? "hover:bg-neutral-800 text-white"
                : "hover:bg-neutral-100 text-black"
            }`}
          >
            ✕
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
