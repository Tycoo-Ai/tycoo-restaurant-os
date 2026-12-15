import React from "react";
import type { ThemeMode } from "./types";

export interface QuantityStepperProps {
  quantity: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  theme?: ThemeMode;
  onChange: (next: number) => void;
}

export function QuantityStepper({
  quantity,
  min = 0,
  max = 50,
  disabled = false,
  theme = "customer",
  onChange,
}: QuantityStepperProps) {
  const isStaff = theme === "staff";

  return (
    <div
      className={[
        "inline-flex items-center rounded-xl border h-9 overflow-hidden",
        isStaff
          ? "border-neutral-700 bg-neutral-900 text-white"
          : "border-black bg-white text-black",
        disabled ? "opacity-45" : "",
      ].join(" ")}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={disabled || quantity <= min}
        onClick={() => onChange(Math.max(min, quantity - 1))}
        className="h-full w-9 inline-flex items-center justify-center font-bold hover:bg-[#FACC15] hover:text-black disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-current tycoo-transition cursor-pointer"
      >
        −
      </button>
      <span className="min-w-8 text-center text-sm font-bold tabular-nums px-1">
        {quantity}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={disabled || quantity >= max}
        onClick={() => onChange(Math.min(max, quantity + 1))}
        className="h-full w-9 inline-flex items-center justify-center font-bold bg-[#FACC15] text-black hover:bg-[#eab308] disabled:opacity-40 tycoo-transition cursor-pointer"
      >
        +
      </button>
    </div>
  );
}
