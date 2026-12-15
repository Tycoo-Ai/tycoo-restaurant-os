import React from "react";
import type { ThemeMode } from "./types";

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  theme?: ThemeMode;
}

export function Chip({
  selected = false,
  theme = "customer",
  className = "",
  children,
  ...props
}: ChipProps) {
  const stateClasses = (() => {
    if (theme === "customer") {
      return selected
        ? "bg-black text-white border-black"
        : "bg-white text-black border-neutral-300 hover:bg-neutral-100";
    }
    return selected
      ? "bg-[#FACC15] text-[#000000] border-[#FACC15]"
      : "bg-neutral-900 text-[#FFFFFF] border-neutral-700 hover:bg-neutral-800";
  })();

  return (
    <button
      type="button"
      aria-pressed={selected}
      className={[
        "inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-sm font-medium whitespace-nowrap tycoo-transition cursor-pointer",
        "disabled:opacity-45 disabled:cursor-not-allowed",
        stateClasses,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
