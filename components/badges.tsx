import type { VerificationLabel } from "@/lib/types";
import Badge, { type Tone } from "@/components/ui/Badge";

const TONE: Record<VerificationLabel, Tone> = { Verified: "success", "Needs review": "high", Suspicious: "critical" };

// One badge per case. Org-only: the citizen never sees verification.
export function VerificationBadge({ label }: { label: VerificationLabel }) {
  return <Badge tone={TONE[label]}>{label}</Badge>;
}

export function HumanConfirmTag() {
  return <Badge tone="high">Human confirm</Badge>;
}
