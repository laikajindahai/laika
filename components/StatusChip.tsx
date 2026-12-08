import { STATUS_LABEL, type CaseStatus } from "@/lib/types";

const TONE: Partial<Record<CaseStatus, string>> = {
  offered: "bg-amber-100 text-amber-950",
  unaccepted: "bg-red-100 text-red-900",
  under_review: "bg-orange-100 text-orange-950",
  flagged_fake: "bg-stone-300 text-stone-800",
  accepted: "bg-sky-100 text-sky-950",
  volunteer_assigned: "bg-sky-100 text-sky-950",
  on_the_way: "bg-emerald-100 text-emerald-950",
  arrived: "bg-emerald-100 text-emerald-950",
  rescued: "bg-emerald-200 text-emerald-950",
  closed: "bg-stone-200 text-stone-700",
};

// The lifecycle status of a case as a small chip. Internal wording: citizens never see this.
export default function StatusChip({ status }: { status: CaseStatus }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-bold ${TONE[status] ?? "bg-stone-100 text-stone-800"}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
