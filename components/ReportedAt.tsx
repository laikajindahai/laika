"use client";

import { formatAgo, useNow } from "@/lib/useNow";

// "Reported 12:42 PM, 3 min ago": local time plus a relative time that refreshes every 30 seconds.
// `New` shows a small badge for cases reported in the last 5 minutes.
export function isNewCase(iso: string, now: number | null): boolean {
  return now !== null && now - new Date(iso).getTime() < 5 * 60_000;
}

export default function ReportedAt({ at, className = "text-xs text-stone-500", label = "Reported" }: { at: string; className?: string; label?: string }) {
  const now = useNow(30_000);
  const t = new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  return (
    <span className={className}>
      {label} {t}
      {now !== null ? `, ${formatAgo(at, now)}` : ""}
    </span>
  );
}

export function NewBadge({ at }: { at: string }) {
  const now = useNow(30_000);
  if (!isNewCase(at, now)) return null;
  return <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">New</span>;
}
