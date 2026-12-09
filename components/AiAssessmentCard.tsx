import { CARE_LEVEL_LABEL } from "@/lib/ai/schemas";
import type { Case } from "@/lib/types";
import UrgencyChip from "@/components/UrgencyChip";
import Badge from "@/components/ui/Badge";
import { SectionTitle } from "@/components/ui/Card";

// Staff only (admin and organizations). Never rendered on a citizen page.
export default function AiAssessmentCard({ c }: { c: Case }) {
  const a = c.ai;
  if (!a && c.aiUnavailable) {
    return (
      <section className="rounded-md border border-line bg-surface p-4">
        <SectionTitle className="mb-1">AI assessment (advisory)</SectionTitle>
        <p className="text-sm text-muted">AI unavailable for this report. The urgency comes from the rule-based triage only.</p>
      </section>
    );
  }
  if (!a) return null;
  return (
    <section className="rounded-md border border-line bg-surface p-4">
      <SectionTitle className="mb-1">AI assessment (advisory)</SectionTitle>
      <p className="tnum mb-3 text-xs text-muted">
        {a.model} · {new Date(a.at).toLocaleString("en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}. A person
        decides. It never lowers the urgency.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <UrgencyChip urgency={a.urgency} />
        <span className="font-medium">{CARE_LEVEL_LABEL[a.care_level]}</span>
        <span className="text-muted">species: {a.species}</span>
        <span className="tnum text-muted">confidence {Math.round(a.confidence * 100)}%</span>
        {a.needs_human_review && <Badge tone="high">Review requested</Badge>}
        {!a.photo_matches_description && <Badge tone="critical">Photo may not match the description</Badge>}
      </div>
      <p className="mt-3 text-sm">{a.condition_summary}</p>
      {a.visible_signs.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Visible:</span> {a.visible_signs.join("; ")}
        </p>
      )}
      {a.urgency_reasons.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Why this urgency:</span> {a.urgency_reasons.join("; ")}
        </p>
      )}
      {a.required_capabilities.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Needs:</span> {a.required_capabilities.join(", ")}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">First aid card chosen: {a.first_aid_card_id}</p>
    </section>
  );
}
