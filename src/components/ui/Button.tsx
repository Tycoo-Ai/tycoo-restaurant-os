import React from "react";
import type { ThemeMode } from "./types";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  theme?: ThemeMode;
  loading?: boolean;
  fullWidth?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3 text-sm rounded-lg",
  md: "h-11 px-4 text-sm font-semibold rounded-xl",
  lg: "h-12 px-5 text-base font-semibold rounded-xl",
};

export function Button({
  variant = "primary",
  size = "md",
  theme = "customer",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const variantClasses = (() => {
    if (variant === "primary") {
      return isDisabled && !loading
        ? theme === "customer"
          ? "bg-neutral-200 text-neutral-600"
          : "bg-neutral-800 text-neutral-400"
        : "bg-[#FACC15] text-[#000000] hover:bg-[#eab308] active:bg-[#ca8a04]";
    }
    if (variant === "danger") {
      return "bg-[#DC2626] text-[#FFFFFF] hover:bg-[#b91c1c] disabled:opacity-50";
    }
    if (variant === "secondary") {
      return theme === "customer"
        ? "bg-white text-[#000000] border border-neutral-300 hover:bg-neutral-100 disabled:opacity-50"
        : "bg-neutral-900 text-[#FFFFFF] border border-neutral-700 hover:bg-neutral-800 disabled:opacity-50";
    }
    return theme === "customer"
      ? "bg-transparent text-[#000000] hover:bg-neutral-100 disabled:opacity-50"
      : "bg-transparent text-[#FFFFFF] hover:bg-neutral-900 disabled:opacity-50";
  })();

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        "inline-flex items-center justify-center gap-2 font-medium tycoo-transition cursor-pointer",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15]",
        "disabled:cursor-not-allowed",
        SIZE_CLASSES[size],
        variantClasses,
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      ) : null}
      <span>{children}</span>
    </button>
  );
}
