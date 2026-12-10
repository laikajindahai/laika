// What a directory listing can do, read from the services text it was imported with. Most listings only say
// things like "Surgery" or "Emergency care", so most specialist capabilities are UNKNOWN, not "no".
// Unknown scores a neutral 40 in dispatch and is shown as low data confidence; it is never treated as 0.

import { HARD_CAPABILITIES } from "./dispatchConfig";

const RULES: [RegExp, string][] = [
  [/\bsurg/i, "surgery"],
  [/orthop|fracture/i, "orthopaedic"],
  [/ophthal|\beye\b/i, "ophthalmology"],
  [/large animal|cattle|livestock|equine|\bcow\b|gaushala/i, "large_animal"],
  [/\bbirds?\b|avian|raptor/i, "avian"],
  [/exotic|reptile/i, "exotic"],
  [/neonat/i, "neonatal"],
  [/antivenom|anti-venom/i, "antivenom"],
  [/isolation|infectious|parvo|distemper/i, "isolation_infectious"],
  [/emergency|critical care|trauma|general consult|veterinary care|treatment/i, "general_practice"],
  [/wound|trauma/i, "wound_care"],
];

export function servicesToCapabilities(services: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of services) for (const [re, cap] of RULES) if (re.test(s)) out.add(cap);
  return [...out].sort();
}

export const UNKNOWN_COVERAGE = 0.4;

// 0..1: the share of the case's specialist needs the organization is known to cover.
// `known` is null when nothing is known about the organization (no linked listing): neutral, low confidence.
export function coverage(required: readonly string[] | undefined, known: readonly string[] | null): { score: number; confidence: "ok" | "low" } {
  const need = (required ?? []).filter((c) => (HARD_CAPABILITIES as readonly string[]).includes(c));
  if (need.length === 0) return { score: 1, confidence: "ok" };
  if (known === null) return { score: UNKNOWN_COVERAGE, confidence: "low" };
  const covered = need.filter((c) => known.includes(c)).length;
  // Listings rarely name specialties, so a need the listing does not mention is "not known", not "cannot": it scores neutral, never lower.
  return { score: (covered + UNKNOWN_COVERAGE * (need.length - covered)) / need.length, confidence: covered === need.length ? "ok" : "low" };
}
