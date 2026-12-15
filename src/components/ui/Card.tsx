import React from "react";
import type { ThemeMode } from "./types";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  theme?: ThemeMode;
  padding?: "none" | "sm" | "md" | "lg";
}

const PADDING_MAP: Record<NonNullable<CardProps["padding"]>, string> = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-6",
};

export function Card({
  theme = "customer",
  padding = "md",
  className = "",
  children,
  ...props
}: CardProps) {
  const surfaceClasses =
    theme === "customer"
      ? "bg-white text-black border border-neutral-200"
      : "bg-neutral-950 text-white border border-neutral-800";

  return (
    <div
      className={[
        "rounded-2xl tycoo-transition",
        surfaceClasses,
        PADDING_MAP[padding],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}
