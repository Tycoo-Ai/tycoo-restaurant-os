import React from "react";
import type { ThemeMode } from "./types";

export interface SkeletonProps {
  theme?: ThemeMode;
  className?: string;
}

export function Skeleton({
  theme = "customer",
  className = "h-4 w-full",
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={[
        "rounded-lg animate-pulse",
        theme === "customer" ? "bg-neutral-200" : "bg-neutral-800",
        className,
      ].join(" ")}
    />
  );
}
