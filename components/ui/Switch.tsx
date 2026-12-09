"use client";

import { cn } from "./cn";

// On/off switch with a 44px hit area.
export default function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className="inline-flex h-12 w-12 shrink-0 items-center justify-center"
    >
      <span className={cn("relative h-5 w-9 rounded-full border transition-colors duration-150", on ? "border-orange bg-orange" : "border-line-strong bg-raised")}>
        <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full transition-[left] duration-150 ease-out", on ? "left-[18px] bg-black" : "left-0.5 bg-muted")} />
      </span>
    </button>
  );
}
