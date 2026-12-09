import { CARE_LEVEL_LABEL } from "@/lib/ai/schemas";
import type { Case } from "@/lib/types";
import UrgencyChip from "@/components/UrgencyChip";

// Staff only (admin and organizations). Never rendered on a citizen page.
export default function AiAssessmentCard({ c }: { c: Case }) {
  const a = c.ai;
  if (!a && c.aiUnavailable) {
    return (
      <section className="rounded-lg border border-stone-300 bg-stone-50 p-4">
        <h2 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-stone-600">AI assessment (advisory)</h2>
        <p className="text-sm text-stone-700">AI unavailable for this report. The urgency comes from the rule-based triage only.</p>
      </section>
    );
  }
  if (!a) return null;
  return (
    <section className="rounded-lg border border-sky-300 bg-sky-50 p-4">
      <h2 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-sky-900">AI assessment (advisory)</h2>
      <p className="mb-2 text-xs text-sky-900">
        {a.model} · {new Date(a.at).toLocaleString("en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}. A person
        decides. It never lowers the urgency.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <UrgencyChip urgency={a.urgency} />
        <b>{CARE_LEVEL_LABEL[a.care_level]}</b>
        <span className="text-stone-600">species: {a.species}</span>
        <span className="text-stone-600">confidence {Math.round(a.confidence * 100)}%</span>
        {a.needs_human_review && <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-bold text-amber-950">Review requested</span>}
        {!a.photo_matches_description && (
          <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-900">Photo may not match the description</span>
        )}
      </div>
      <p className="mt-2 text-sm text-stone-800">{a.condition_summary}</p>
      {a.visible_signs.length > 0 && (
        <p className="mt-1 text-sm text-stone-700">
          <b>Visible:</b> {a.visible_signs.join("; ")}
        </p>
      )}
      {a.urgency_reasons.length > 0 && (
        <p className="mt-1 text-sm text-stone-700">
          <b>Why this urgency:</b> {a.urgency_reasons.join("; ")}
        </p>
      )}
      {a.required_capabilities.length > 0 && (
        <p className="mt-1 text-sm text-stone-700">
          <b>Needs:</b> {a.required_capabilities.join(", ")}
        </p>
      )}
      <p className="mt-1 text-xs text-stone-500">First aid card chosen: {a.first_aid_card_id}</p>
    </section>
  );
}
