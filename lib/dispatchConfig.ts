// Dispatch weight profiles. This is the one place the weights live: not in a prompt, not inline.
// Factors are the six the dispatch already scores (0-100 each): distance, capability fit, availability
// (open now + free capacity), volunteers on shift, reviews, past response.
//
// Gemini does not invent weights. It may suggest a profile NAME from this list (see allowedProfiles);
// code looks the numbers up, so a case's ranking can be replayed and explained.

export const FACTORS = ["distance", "capability", "availability", "volunteers", "reviews", "past"] as const;
export type Factor = (typeof FACTORS)[number];
export type Weights = Record<Factor, number>;

export const PROFILE_NAMES = ["critical", "high", "watch", "low", "expertise", "critical_expertise"] as const;
export type ProfileName = (typeof PROFILE_NAMES)[number];

// Every profile: integers 0-60, distance at least 10, sum 100 (validWeights in autoDispatch).
const CRITICAL: Weights = { distance: 45, capability: 25, availability: 15, volunteers: 10, reviews: 3, past: 2 };
// Expertise outranks location: capability + reviews (60) against distance (15).
const EXPERTISE: Weights = { distance: 15, capability: 40, availability: 10, volunteers: 5, reviews: 20, past: 10 };

// Critical + a capability only a specialist has: take the larger weight of each factor from the critical and
// expertise profiles, then scale back to 100 (largest remainder, so the sum is exactly 100).
export function blendProfiles(a: Weights, b: Weights): Weights {
  const maxed = FACTORS.map((k) => Math.max(a[k], b[k]));
  const total = maxed.reduce((x, y) => x + y, 0);
  const exact = maxed.map((v) => (v * 100) / total);
  const floor = exact.map(Math.floor);
  let left = 100 - floor.reduce((x, y) => x + y, 0);
  const order = exact.map((v, i) => ({ i, rem: v - Math.floor(v) })).sort((p, q) => q.rem - p.rem || p.i - q.i);
  for (const { i } of order) {
    if (left-- <= 0) break;
    floor[i]++;
  }
  return Object.fromEntries(FACTORS.map((k, i) => [k, floor[i]])) as Weights;
}

export const PROFILES: Record<ProfileName, Weights> = {
  critical: CRITICAL,
  high: { distance: 35, capability: 25, availability: 15, volunteers: 10, reviews: 10, past: 5 },
  watch: { distance: 20, capability: 25, availability: 10, volunteers: 10, reviews: 20, past: 15 },
  low: { distance: 15, capability: 25, availability: 10, volunteers: 10, reviews: 25, past: 15 },
  expertise: EXPERTISE,
  critical_expertise: blendProfiles(CRITICAL, EXPERTISE),
};

export const PROFILE_LABEL: Record<ProfileName, string> = {
  critical: "Critical: nearest help first",
  high: "High: near, with good fit",
  watch: "Watch: fit and reviews count more",
  low: "Low: fit and reviews count more",
  expertise: "Expertise: the right specialist outranks distance",
  critical_expertise: "Critical with a specialist need: near and equipped",
};

// What a general clinic cannot do. A case that needs one of these is ranked mostly on who can do it.
export const HARD_CAPABILITIES = ["surgery", "orthopaedic", "ophthalmology", "large_animal", "avian", "exotic", "neonatal", "antivenom", "isolation_infectious"] as const;

export function needsExpertise(capabilities: readonly string[] | undefined): boolean {
  return (capabilities ?? []).some((c) => (HARD_CAPABILITIES as readonly string[]).includes(c));
}

type Urgency = "CRITICAL" | "HIGH" | "WATCH" | "LOW";

export function defaultProfile(urgency: Urgency, capabilities: readonly string[] | undefined): ProfileName {
  const expert = needsExpertise(capabilities);
  if (urgency === "CRITICAL") return expert ? "critical_expertise" : "critical";
  if (expert) return "expertise";
  return urgency === "HIGH" ? "high" : urgency === "WATCH" ? "watch" : "low";
}

// The profiles Gemini may pick for a case. A CRITICAL case can never be moved to a profile that cares less
// about distance; any other answer is ignored and the code default is used.
export function allowedProfiles(urgency: Urgency): readonly ProfileName[] {
  return urgency === "CRITICAL" ? ["critical", "critical_expertise"] : ["high", "watch", "low", "expertise"];
}

export function pickProfile(urgency: Urgency, capabilities: readonly string[] | undefined, suggested: string | null | undefined): { profile: ProfileName; source: "ai" | "default" } {
  const def = defaultProfile(urgency, capabilities);
  if (suggested && (allowedProfiles(urgency) as readonly string[]).includes(suggested) && !(needsExpertise(capabilities) && !suggested.includes("expertise"))) {
    return { profile: suggested as ProfileName, source: "ai" };
  }
  return { profile: def, source: "default" };
}
