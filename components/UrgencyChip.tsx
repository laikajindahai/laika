import type { Urgency } from "@/lib/types";
import Badge, { Dot, type Tone } from "@/components/ui/Badge";

const TONE: Record<Urgency, Tone> = { CRITICAL: "critical", HIGH: "high", WATCH: "watch", LOW: "low" };

export function urgencyTone(u: Urgency): Tone {
  return TONE[u];
}

// Urgency as a small dot plus the word. `big` is the larger inline form (no fill, just type).
export default function UrgencyChip({ urgency, big }: { urgency: Urgency; big?: boolean }) {
  if (big) {
    return (
      <span className="inline-flex items-center gap-2 text-xl">
        <Dot tone={TONE[urgency]} className="h-2.5 w-2.5" />
        {urgency}
      </span>
    );
  }
  return <Badge tone={TONE[urgency]}>{urgency}</Badge>;
}

// Dot only, for dense tables. Carries the word as a tooltip and for screen readers.
export function UrgencyDot({ urgency }: { urgency: Urgency }) {
  return (
    <span className="inline-flex items-center gap-2" title={urgency}>
      <Dot tone={TONE[urgency]} />
      <span className="sr-only">{urgency}</span>
    </span>
  );
}
