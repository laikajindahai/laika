import type { Case, Factors, FactorKey, Org, Urgency, Weights } from "./types";

// Pure parts of automatic dispatch, safe for the browser: labels, preset weights, scoring helpers and
// the per-organization state shown on the admin and organization screens. The engine itself (who gets
// an offer, when) runs on the server in lib/server/dispatch.ts.

const round1 = (n: number) => Math.round(n * 10) / 10;

export const FACTOR_LABEL: Record<FactorKey, string> = {
  distance: "Distance",
  capability: "Capability fit",
  availability: "Availability",
  volunteers: "Volunteers",
  reviews: "Reviews",
  past: "Past response",
};
export const FACTOR_KEYS: FactorKey[] = ["distance", "capability", "availability", "volunteers", "reviews", "past"];

// distance / capability / availability / volunteers / reviews / past
export const PRESET_WEIGHTS: Record<Urgency, Weights> = {
  CRITICAL: { distance: 45, capability: 25, availability: 15, volunteers: 10, reviews: 3, past: 2 },
  HIGH: { distance: 35, capability: 25, availability: 15, volunteers: 10, reviews: 10, past: 5 },
  WATCH: { distance: 20, capability: 25, availability: 10, volunteers: 10, reviews: 20, past: 15 },
  LOW: { distance: 15, capability: 25, availability: 10, volunteers: 10, reviews: 25, past: 15 },
};

// ---- Care level and capability ----

export type CareLevelId = "first_aid_and_shelter" | "veterinary_clinic" | "emergency_hospital" | "wildlife_specialist" | "snake_handler" | "other";

export function careLevelOf(c: Case): CareLevelId {
  if (c.ai?.care_level) return c.ai.care_level;
  if (c.species === "snake") return "snake_handler";
  if (c.urgency === "CRITICAL") return "emergency_hospital";
  if (c.urgency === "HIGH") return "veterinary_clinic";
  return "first_aid_and_shelter";
}


// How well one kind of organization suits one care level, 0-100.
export function capabilityFit(o: Org, care: CareLevelId, c: Case): number {
  const emergency = o.type === "hospital" ? 100 : o.emergency ? 75 : 45;
  switch (care) {
    case "emergency_hospital":
      return o.type === "ngo" ? 30 : emergency;
    case "veterinary_clinic":
      return o.type === "veterinarian" ? 100 : o.type === "hospital" ? 90 : 40;
    case "first_aid_and_shelter":
      return o.type === "ngo" ? 100 : o.type === "veterinarian" ? 60 : 55;
    case "wildlife_specialist":
      return o.type === "ngo" ? (o.species.includes(c.species) ? 90 : 70) : o.type === "hospital" ? 60 : 40;
    case "snake_handler":
      return o.type === "ngo" && o.species.includes("snake") ? 95 : o.type === "ngo" ? 60 : 20;
    default:
      return 60;
  }
}

// Bayesian mean with a prior of 20 reviews at 4.0, mapped from 1-5 to 0-100. No reviews = 50.
export function reviewScore(rating: Org["rating"]): number {
  if (!rating || rating.count <= 0) return 50;
  const bayes = (20 * 4.0 + rating.count * rating.mean) / (20 + rating.count);
  return Math.round(Math.max(0, Math.min(100, ((bayes - 1) / 4) * 100)));
}

export function scoreOf(f: Factors, w: Weights): number {
  return round1(FACTOR_KEYS.reduce((s, k) => s + w[k] * f[k], 0) / 100);
}

// Valid when every weight is an integer 0-60, distance is at least 10 and the sum is 100.
export function validWeights(w: Weights): boolean {
  const vals = FACTOR_KEYS.map((k) => w[k]);
  return vals.every((v) => Number.isInteger(v) && v >= 0 && v <= 60) && w.distance >= 10 && vals.reduce((a, b) => a + b, 0) === 100;
}

export type OrgDispatchState = "Queued" | "Sent" | "Seen" | "Declined" | "Timed out" | "Taken" | "Accepted" | "Passed";

export function orgDispatchState(c: Case, orgId: string): OrgDispatchState {
  const o = [...c.offers].reverse().find((x) => x.orgId === orgId);
  if (!o) return "Queued";
  switch (o.state) {
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Declined";
    case "timeout":
      return "Timed out";
    case "passed":
      return "Passed";
    case "cancelled":
      return "Taken";
    default:
      return o.seenAt ? "Seen" : "Sent";
  }
}
