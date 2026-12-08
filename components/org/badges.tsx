import type { VerificationLabel } from "@/lib/types";

const STYLE: Record<VerificationLabel, string> = {
  Verified: "bg-emerald-100 text-emerald-900",
  "Needs review": "bg-amber-100 text-amber-900",
  Suspicious: "bg-red-100 text-red-900",
};

// One badge per case. Org-only: the citizen never sees verification.
export function VerificationBadge({ label }: { label: VerificationLabel }) {
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${STYLE[label]}`}>{label}</span>;
}

export function HumanConfirmTag() {
  return (
    <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-950">
      Human confirm
    </span>
  );
}
