"use client";

import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

// A selectable pill: filters, type chips, answer options. 44px tall so it is easy to tap.
export default function Chip({
  selected,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-colors duration-150 ease-out select-none",
        selected ? "border-orange bg-hover text-fg" : "border-line-strong bg-surface text-fg hover:bg-hover",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
