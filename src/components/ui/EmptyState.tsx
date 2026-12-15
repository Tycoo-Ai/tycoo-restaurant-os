import React from "react";
import { Button } from "./Button";
import type { ThemeMode } from "./types";

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  theme?: ThemeMode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  theme = "customer",
}: EmptyStateProps) {
  const isStaff = theme === "staff";

  return (
    <div
      className={[
        "flex flex-col items-center justify-center text-center rounded-2xl border p-8 gap-3",
        isStaff
          ? "bg-neutral-950 border-neutral-800 text-white"
          : "bg-neutral-50 border-neutral-200 text-black",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className={`h-11 w-11 rounded-full flex items-center justify-center border text-lg font-bold ${
          isStaff
            ? "border-neutral-700 text-[#FACC15]"
            : "border-neutral-300 text-black"
        }`}
      >
        —
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {description ? (
        <p
          className={`text-sm max-w-sm ${isStaff ? "text-neutral-400" : "text-neutral-600"}`}
        >
          {description}
        </p>
      ) : null}
      {actionLabel && onAction ? (
        <div className="mt-1">
          <Button variant="primary" size="sm" theme={theme} onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
