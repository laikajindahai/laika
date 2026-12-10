import { describe, expect, it } from "vitest";
import { distanceFactor, reviewScore, scoreOf, sortAndNumber, validWeights } from "../lib/autoDispatch";
import { PROFILES, PROFILE_NAMES } from "../lib/dispatchConfig";
import type { Factors, RankedOrg } from "../lib/types";

// Factors the way dispatch computes them: distance against the pass radius, reviews damped by count.
const f = (km: number, radius: number, rating: { count: number; mean: number }, capability: number): Factors => ({
  distance: distanceFactor(km, radius),
  capability,
  availability: 100,
  volunteers: 100,
  reviews: reviewScore(rating),
  past: 50,
});

describe("every profile is valid for dispatch", () => {
  for (const n of PROFILE_NAMES) it(n, () => expect(validWeights(PROFILES[n])).toBe(true));
});

describe("headline rule 1: a critical case values distance over reputation", () => {
  it("a 2-star clinic 2 km away beats a 4.9-star hospital 9 km away", () => {
    const clinic = f(2, 20, { count: 150, mean: 2.0 }, 70);
    const hospital = f(9, 20, { count: 150, mean: 4.9 }, 70);
    expect(scoreOf(clinic, PROFILES.critical)).toBeGreaterThan(scoreOf(hospital, PROFILES.critical));
  });
  it("the same pair flips for a case with no urgency, where reviews count", () => {
    const clinic = f(2, 20, { count: 150, mean: 2.0 }, 70);
    const hospital = f(9, 20, { count: 150, mean: 4.9 }, 70);
    expect(scoreOf(hospital, PROFILES.low)).toBeGreaterThan(scoreOf(clinic, PROFILES.low));
  });
});

describe("headline rule 2: a serious case that needs a specialist goes to the specialist", () => {
  // capability 100 = known to cover the specialty; 40 = unknown (neutral). Radius 20 km.
  const general = f(2, 20, { count: 80, mean: 3.2 }, 40);
  const specialist = f(14, 20, { count: 80, mean: 4.6 }, 100);
  it("with the expertise profile the 14 km specialist beats the 2 km general clinic", () => {
    expect(scoreOf(specialist, PROFILES.expertise)).toBeGreaterThan(scoreOf(general, PROFILES.expertise));
  });
  it("with the plain high profile the nearer clinic wins at this distance, so the override is what changes the outcome", () => {
    expect(scoreOf(general, PROFILES.high)).toBeGreaterThan(scoreOf(specialist, PROFILES.high));
  });
  it("critical + specialist (the blend): near and equipped wins over far and equipped, and equipped wins over near and unequipped at a similar distance", () => {
    const nearEquipped = f(3, 20, { count: 80, mean: 4.0 }, 100);
    const farEquipped = f(12, 20, { count: 80, mean: 4.0 }, 100);
    const nearGeneral = f(3, 20, { count: 80, mean: 4.0 }, 40);
    const p = PROFILES.critical_expertise;
    expect(scoreOf(nearEquipped, p)).toBeGreaterThan(scoreOf(farEquipped, p));
    expect(scoreOf(nearEquipped, p)).toBeGreaterThan(scoreOf(nearGeneral, p));
  });
});

describe("reviews are damped by how many there are", () => {
  it("3 five-star reviews do not beat 300 reviews at 4.6", () => {
    expect(reviewScore({ count: 3, mean: 5 })).toBeLessThan(reviewScore({ count: 300, mean: 4.6 }));
  });
  it("no rating is neutral, not zero", () => expect(reviewScore(undefined)).toBe(50));
});

describe("distance is scored against the radius of the pass", () => {
  it("the same 8 km is worse inside a 10 km pass than a 20 km pass", () => expect(distanceFactor(8, 10)).toBeLessThan(distanceFactor(8, 20)));
  it("edge and beyond score 0", () => {
    expect(distanceFactor(10, 10)).toBe(0);
    expect(distanceFactor(30, 10)).toBe(0);
  });
});

describe("ranking is deterministic", () => {
  const base: RankedOrg[] = ["h", "c", "a", "e", "b", "d", "g", "f"].map((id, i) => ({ orgId: id, rank: 0, score: i % 3 === 0 ? 50 : 40, km: i % 2 ? 3 : 4, factors: f(3, 10, { count: 10, mean: 4 }, 50) }));
  it("shuffling the input 50 times gives one identical order, including exact ties", () => {
    const expected = sortAndNumber(structuredClone(base)).map((r) => `${r.rank}:${r.orgId}`).join(",");
    let seed = 12345;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let n = 0; n < 50; n++) {
      const shuffled = structuredClone(base);
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      expect(sortAndNumber(shuffled).map((r) => `${r.rank}:${r.orgId}`).join(",")).toBe(expected);
    }
  });
});

import { capabilityFit, filterReason } from "../lib/autoDispatch";
describe("specialist coverage changes the score, never eligibility", () => {
  const ngo = { type: "ngo", species: [], emergency: false, verified: true, open24x7: true, kennels: { total: 0, used: 0 } } as never;
  const withNeed = { species: "dog", urgency: "CRITICAL", ai: { required_capabilities: ["orthopaedic"] } } as never;
  const noNeed = { species: "dog", urgency: "CRITICAL" } as never;
  it("an NGO is not filtered out of a critical case just because it has no listed specialty", () => {
    // care fit is 30 (>= 25); eligibility uses that, and the blended score (36 with unknown coverage) only ranks.
    expect(capabilityFit(ngo, "emergency_hospital", withNeed)).toBe(36);
    expect(filterReason(ngo, withNeed, 2, 5, Date.now())).toBeNull();
    expect(filterReason(ngo, noNeed, 2, 5, Date.now())).toBeNull();
  });
});
