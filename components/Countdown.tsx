"use client";

import { useNow } from "@/lib/useNow";

// Time left until an offer expires, ticking every second.
export default function Countdown({ until }: { until: string }) {
  const now = useNow(1000);
  if (now === null) return <span className="tnum">–:––</span>;
  const secs = Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return (
    <span className={`tnum ${secs <= 30 ? "text-critical" : ""}`}>
      {m}:{String(s).padStart(2, "0")}
    </span>
  );
}
