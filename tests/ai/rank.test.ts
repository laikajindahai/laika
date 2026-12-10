import { describe, expect, it } from "vitest";
import { RANK_SYSTEM, rankPrompt } from "../../lib/ai/prompts/intake";
import { RankOut } from "../../lib/ai/schemas";
import { FACTORS, PROFILES, PROFILE_NAMES } from "../../lib/dispatchConfig";

describe("the ranking call names a profile, it never returns weights", () => {
  it("the reply schema has a profile enum and no weight numbers", () => {
    expect(RankOut.safeParse({ profile: "critical", rationale: "x", reasons: [] }).success).toBe(true);
    expect(RankOut.safeParse({ profile: "made_up", rationale: "x", reasons: [] }).success).toBe(false);
    expect(RankOut.safeParse({ profile: "critical", weights: { distance: 100 }, rationale: "x", reasons: [] }).success).toBe(false);
  });
  it("the prompt quotes every profile with its numbers from config, so it cannot drift", () => {
    for (const n of PROFILE_NAMES) expect(RANK_SYSTEM).toContain(`${n} = ${FACTORS.map((k) => PROFILES[n][k]).join("/")}`);
  });
  it("the request lists which profiles are allowed for the case", () => {
    const p = (urgency: string) => rankPrompt({ urgency, care_level: "veterinary_clinic", capabilities: [], radius_km: 5, candidates: [] });
    expect(p("CRITICAL")).toContain("allowed_profiles: critical, critical_expertise");
    expect(p("HIGH")).not.toContain("allowed_profiles: critical");
  });
});
