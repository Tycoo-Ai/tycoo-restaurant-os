import React from "react";
import { Button } from "./Button";
import type { ThemeMode } from "./types";

export interface ErrorStateProps {
  title: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  theme?: ThemeMode;
}

export function ErrorState({
  title,
  message,
  retryLabel = "Retry",
  onRetry,
  theme = "customer",
}: ErrorStateProps) {
  const isStaff = theme === "staff";

  return (
    <div
      role="alert"
      className={[
        "flex flex-col items-start gap-2.5 rounded-2xl border border-[#DC2626] p-5",
        isStaff ? "bg-neutral-950 text-white" : "bg-white text-black",
      ].join(" ")}
    >
      <div className="flex items-center gap-2 text-[#DC2626] font-bold text-sm">
        <span aria-hidden="true">!</span>
        <span>{title}</span>
      </div>
      <p
        className={`text-sm ${isStaff ? "text-neutral-300" : "text-neutral-700"}`}
      >
        {message}
      </p>
      {onRetry ? (
        <Button variant="danger" size="sm" theme={theme} onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
