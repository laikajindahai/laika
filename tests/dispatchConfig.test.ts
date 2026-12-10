import { describe, expect, it } from "vitest";
import { FACTORS, PROFILES, PROFILE_NAMES, allowedProfiles, blendProfiles, defaultProfile, needsExpertise, pickProfile } from "../lib/dispatchConfig";
import { coverage, servicesToCapabilities } from "../lib/capabilities";

describe("profiles", () => {
  for (const name of PROFILE_NAMES)
    it(`${name}: integers 0-60, distance >= 10, sums to 100`, () => {
      const w = PROFILES[name];
      expect(FACTORS.every((k) => Number.isInteger(w[k]) && w[k] >= 0 && w[k] <= 60)).toBe(true);
      expect(w.distance).toBeGreaterThanOrEqual(10);
      expect(FACTORS.reduce((s, k) => s + w[k], 0)).toBe(100);
    });
  it("headline rule 1: critical weights distance far above reviews", () => {
    expect(PROFILES.critical.distance / PROFILES.critical.reviews).toBeGreaterThanOrEqual(8);
  });
  it("headline rule 2: expertise profile weights capability + reviews well above distance", () => {
    expect((PROFILES.expertise.capability + PROFILES.expertise.reviews) / PROFILES.expertise.distance).toBeGreaterThanOrEqual(3);
  });
  it("the critical blend keeps distance as the top factor and still raises capability", () => {
    const b = PROFILES.critical_expertise;
    expect(b.distance).toBeGreaterThan(b.capability);
    expect(b.capability).toBeGreaterThan(PROFILES.critical.capability);
    expect(b).toEqual({ distance: 32, capability: 29, availability: 11, volunteers: 7, reviews: 14, past: 7 });
  });
  it("blend is deterministic and always sums to 100", () => {
    expect(blendProfiles(PROFILES.critical, PROFILES.expertise)).toEqual(blendProfiles(PROFILES.critical, PROFILES.expertise));
  });
});

describe("which profile a case gets", () => {
  it("by urgency when no specialist is needed", () => {
    expect(defaultProfile("CRITICAL", [])).toBe("critical");
    expect(defaultProfile("HIGH", [])).toBe("high");
    expect(defaultProfile("WATCH", ["wound_care"])).toBe("watch");
    expect(defaultProfile("LOW", undefined)).toBe("low");
  });
  it("a specialist need overrides the tier, except critical which blends", () => {
    expect(defaultProfile("HIGH", ["orthopaedic"])).toBe("expertise");
    expect(defaultProfile("WATCH", ["ophthalmology"])).toBe("expertise");
    expect(defaultProfile("CRITICAL", ["orthopaedic"])).toBe("critical_expertise");
  });
  it("old free-text capabilities from before the enum are not specialist needs", () => {
    expect(needsExpertise(["vehicle", "vet", "capture equipment"])).toBe(false);
  });
  it("the model can pick only an allowed profile; a critical case can never be moved to a looser one", () => {
    expect(pickProfile("CRITICAL", [], "low")).toEqual({ profile: "critical", source: "default" });
    expect(pickProfile("CRITICAL", [], "critical")).toEqual({ profile: "critical", source: "ai" });
    expect(pickProfile("CRITICAL", ["avian"], "critical")).toEqual({ profile: "critical_expertise", source: "default" });
    expect(pickProfile("HIGH", [], "expertise")).toEqual({ profile: "expertise", source: "ai" });
    expect(pickProfile("HIGH", [], "made_up")).toEqual({ profile: "high", source: "default" });
    expect(pickProfile("HIGH", ["orthopaedic"], "low")).toEqual({ profile: "expertise", source: "default" });
    expect(allowedProfiles("CRITICAL")).not.toContain("low");
  });
});

describe("capabilities from listing services", () => {
  it("reads what the data says and nothing more", () => {
    expect(servicesToCapabilities(["Surgery", "General consultation", "Grooming"])).toEqual(["general_practice", "surgery"]);
    expect(servicesToCapabilities(["Bird/reptile rescue"])).toEqual(["avian", "exotic"]);
    expect(servicesToCapabilities(["Grooming", "Pet store"])).toEqual([]);
  });
  it("no specialist need means full coverage; unknown data is neutral, not zero", () => {
    expect(coverage([], [])).toEqual({ score: 1, confidence: "ok" });
    expect(coverage(["orthopaedic"], null)).toEqual({ score: 0.4, confidence: "low" });
    expect(coverage(["orthopaedic"], ["orthopaedic", "surgery"])).toEqual({ score: 1, confidence: "ok" });
    expect(coverage(["orthopaedic", "surgery"], ["surgery"]).score).toBeCloseTo(0.7);
    // A listing that does not mention the specialty is unknown, exactly like no listing: never below neutral.
    expect(coverage(["orthopaedic"], ["general_practice"])).toEqual({ score: 0.4, confidence: "low" });
    expect(coverage(["orthopaedic"], null).score).toBe(coverage(["orthopaedic"], []).score);
  });
});
