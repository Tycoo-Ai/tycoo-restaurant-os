import React from "react";
import type { ThemeMode } from "./types";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  theme?: ThemeMode;
}

export function Input({
  label,
  helperText,
  error,
  theme = "customer",
  id,
  className = "",
  ...props
}: InputProps) {
  const inputId =
    id ?? (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
  const isStaff = theme === "staff";

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label ? (
        <label
          htmlFor={inputId}
          className={`text-sm font-medium ${isStaff ? "text-white" : "text-black"}`}
        >
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={[
          "h-11 w-full rounded-xl px-3.5 text-sm tycoo-transition outline-none border",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          isStaff
            ? "bg-neutral-900 text-white placeholder:text-neutral-500"
            : "bg-white text-black placeholder:text-neutral-400",
          error
            ? "border-[#DC2626] focus:border-[#DC2626]"
            : isStaff
              ? "border-neutral-700 focus:border-[#FACC15]"
              : "border-neutral-300 focus:border-black",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />
      {error ? (
        <p role="alert" className="text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      ) : helperText ? (
        <p
          className={`text-xs ${isStaff ? "text-neutral-400" : "text-neutral-500"}`}
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
