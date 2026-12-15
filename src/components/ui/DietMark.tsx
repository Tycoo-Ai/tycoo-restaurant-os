import React from "react";
import type { DietaryType, ThemeMode } from "./types";

export interface DietMarkProps {
  type: DietaryType;
  theme?: ThemeMode;
  showLabel?: boolean;
}

export function DietMark({
  type,
  theme = "customer",
  showLabel = false,
}: DietMarkProps) {
  const isVeg = type === "VEG";
  const isEgg = type === "EGG";
  const strokeColor = isVeg ? "#15803D" : "#DC2626";
  const labelText = isVeg ? "Veg" : isEgg ? "Egg" : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5" aria-label={labelText}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="0.5" y="0.5" width="15" height="15" rx="3" fill="#FFFFFF" />
        <rect
          x="1"
          y="1"
          width="14"
          height="14"
          rx="2.5"
          stroke={strokeColor}
          strokeWidth="1.5"
        />
        {isVeg ? (
          <circle cx="8" cy="8" r="3.75" fill={strokeColor} />
        ) : (
          <path d="M8 4L12 11.25H4L8 4Z" fill={strokeColor} />
        )}
      </svg>
      {isEgg ? (
        <span
          className={`text-[11px] font-semibold leading-none px-1.5 py-0.5 rounded border ${
            theme === "staff"
              ? "border-neutral-700 text-neutral-200 bg-neutral-900"
              : "border-neutral-300 text-neutral-800 bg-neutral-100"
          }`}
        >
          Egg
        </span>
      ) : showLabel ? (
        <span
          className={`text-xs font-medium ${theme === "staff" ? "text-neutral-300" : "text-neutral-700"}`}
        >
          {labelText}
        </span>
      ) : null}
    </span>
  );
}
