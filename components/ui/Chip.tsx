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
        "inline-flex min-h-12 items-center gap-2 rounded-full border px-5 text-sm transition-colors duration-150 ease-out select-none",
        selected ? "border-fg bg-fg text-black" : "border-line-strong bg-surface text-fg hover:border-muted",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
