import type { Species, Urgency } from "../types";
import { SPECIES_LABEL, type TriageResult } from "../triage";
import type { AiAssessmentRecord, AiAssessResult } from "./schemas";

const RANK: Record<Urgency, number> = { CRITICAL: 0, HIGH: 1, WATCH: 2, LOW: 3 };

// The final urgency is the HIGHER of the rule-based triage and the AI. The AI can raise it, never lower it.
export function higherUrgency(a: Urgency, b: Urgency): Urgency {
  return RANK[a] <= RANK[b] ? a : b;
}

export const LOW_CONFIDENCE = 0.6;
const GENERIC = new Set(["generic_injured", "generic_watch"]);

// Combines the scripted triage with an advisory AI result. Without an AI result the rule-based
// triage is used as it is. `unavailable` means the AI was on but the call failed: the case then says
// "AI unavailable" instead of claiming the animal could not be identified.
export function mergeAssessment(
  rule: TriageResult,
  ai: AiAssessResult | null,
  model: string,
  at = new Date().toISOString(),
  unavailable = false,
  versions?: { prompt_version: string; schema_version: string },
): { result: TriageResult; record?: AiAssessmentRecord } {
  if (!ai) {
    if (unavailable && rule.species === "other") {
      return {
        result: {
          ...rule,
          speciesLabel: "Animal (AI unavailable)",
          summary: rule.summary.replace(/^Animal \(species not confirmed\)\./, "Animal (AI unavailable)."),
        },
      };
    }
    return { result: rule };
  }
  const visible = ai.species !== "unknown";
  const aiSpecies: Species = ai.species === "unknown" ? "other" : ai.species;
  // The photo is the main evidence: an unknown rule species takes the AI's species.
  const species: Species = rule.species === "other" ? aiSpecies : rule.species;
  const speciesLabel = ai.species === "unknown" && rule.species === "other" ? "Animal (none visible in the photo)" : undefined;
  // Only a card that already exists is ever used; a generic rule card gives way to a specific one.
  const firstAidScriptId = GENERIC.has(rule.firstAidScriptId) && !GENERIC.has(ai.first_aid_card_id) ? ai.first_aid_card_id : rule.firstAidScriptId;
  const label = speciesLabel ?? SPECIES_LABEL[species];
  // Keep the reporter's note from the rule summary, but lead with what the AI saw.
  const note = rule.summary.match(/ Reporter note: ".*"$/)?.[0] ?? "";
  const summary = visible || rule.species !== "other" ? `${label}. ${ai.condition_summary}${note}` : `${label}.${note}`;
  // "unsure" (dark, blurry, a screenshot of an animal) is never rejected: it is treated as at least HIGH and
  // flagged for a person. A false HIGH costs time; a missed CRITICAL costs a life.
  // The same floor applies when the model is not confident about the urgency level itself (below 0.6).
  const unsure = ai.animal_present === "unsure" || ai.tier_confidence < LOW_CONFIDENCE || ai.confidence < LOW_CONFIDENCE;
  const aiUrgency = unsure ? higherUrgency(ai.urgency, "HIGH") : ai.urgency;
  const flagged: AiAssessResult = unsure ? { ...ai, urgency: aiUrgency, needs_human_review: true } : ai;
  return {
    result: { ...rule, species, urgency: higherUrgency(rule.urgency, aiUrgency), firstAidScriptId, summary, speciesLabel },
    record: { ...flagged, model, at, ...versions },
  };
}

// A person confirms the triage when the AI is unsure, asks for review, or the rule-based triage is.
export function aiNeedsConfirm(ai: AiAssessmentRecord | undefined): boolean {
  return Boolean(ai && (ai.confidence < LOW_CONFIDENCE || ai.tier_confidence < LOW_CONFIDENCE || ai.needs_human_review || ai.animal_present === "unsure" || ai.species === "unknown"));
}
