import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "critical" | "high" | "watch" | "low" | "success";

export const DOT: Record<Tone, string> = {
  neutral: "bg-muted",
  critical: "bg-critical",
  high: "bg-high",
  watch: "bg-watch",
  low: "bg-low",
  success: "bg-success",
};

export function Dot({ tone = "neutral", className }: { tone?: Tone; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2 w-2 shrink-0 rounded-full", DOT[tone], className)} />;
}

// Thin 1px badge with a small status dot. Text stays in the foreground color for contrast.
export default function Badge({ tone = "neutral", dot = true, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border border-line-strong px-2 py-0.5 text-xs", className)}>
      {dot && <Dot tone={tone} className="h-1.5 w-1.5" />}
      {children}
    </span>
  );
}
