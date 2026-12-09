import { STATUS_LABEL, type CaseStatus } from "@/lib/types";
import Badge, { type Tone } from "@/components/ui/Badge";

const TONE: Partial<Record<CaseStatus, Tone>> = {
  offered: "high",
  unaccepted: "critical",
  under_review: "high",
  flagged_fake: "low",
  accepted: "watch",
  volunteer_assigned: "watch",
  on_the_way: "success",
  arrived: "success",
  rescued: "success",
  closed: "low",
};

// The lifecycle status of a case. Internal wording: citizens never see this.
export default function StatusChip({ status }: { status: CaseStatus }) {
  return <Badge tone={TONE[status] ?? "neutral"}>{STATUS_LABEL[status]}</Badge>;
}
