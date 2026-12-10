import { CARE_LEVEL_LABEL } from "@/lib/ai/schemas";
import { safetyForCase, safetyMessage } from "@/lib/ai/safety";
import type { Case } from "@/lib/types";
import UrgencyChip from "@/components/UrgencyChip";
import Badge from "@/components/ui/Badge";
import { SectionTitle } from "@/components/ui/Card";

// Staff only (admin and organizations). Never rendered on a citizen page.
export default function AiAssessmentCard({ c }: { c: Case }) {
  const a = c.ai;
  const unchecked = c.photoUnchecked ? (
    <p className="mt-1 text-sm font-medium text-critical">Photo not checked by the AI: confirm it shows an animal before dispatching.</p>
  ) : null;
  if (!a && (c.aiUnavailable || c.photoUnchecked)) {
    return (
      <section className="rounded-md border border-line bg-surface p-4">
        <SectionTitle className="mb-1">AI assessment (advisory)</SectionTitle>
        <p className="text-sm text-muted">AI unavailable for this report. The urgency comes from the rule-based triage only.</p>
        {unchecked}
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
        {a.animal_present === "unsure" && <Badge tone="high">Animal not certain in the photo</Badge>}
        {a.image_quality === "poor" && <Badge tone="high">Poor photo</Badge>}
        {!a.photo_matches_description && <Badge tone="critical">Photo may not match the description</Badge>}
      </div>
      {/* Records saved before these fields existed lack them, so each is read defensively. */}
      {(a.act_within_hours !== undefined || a.count > 1) && (
        <p className="tnum mt-2 text-sm text-muted">
          {a.act_within_hours !== undefined && <>Act within about {a.act_within_hours} h. </>}
          {a.count > 1 && <>{a.count} animals. </>}
          {a.age_class && a.age_class !== "unknown" && <>{a.age_class}. </>}
          {a.size_class && a.size_class !== "unknown" && <>{a.size_class}. </>}
          {a.tier_confidence !== undefined && <>Urgency confidence {Math.round(a.tier_confidence * 100)}%.</>}
        </p>
      )}
      {safetyMessage(safetyForCase(c)) && <p className="mt-2 text-sm font-medium">Safety: {safetyMessage(safetyForCase(c))}</p>}
      <p className="mt-3 text-sm">{a.condition_summary}</p>
      {a.severity && a.severity !== "none" && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Severity:</span> {a.severity}
          {a.visible_findings?.length > 0 && <> ({a.visible_findings.map((x) => `${x.finding}, ${x.body_part}: ${x.severity}`).join("; ")})</>}
        </p>
      )}
      {a.red_flags?.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Red flags:</span> {a.red_flags.join("; ")}
        </p>
      )}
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
