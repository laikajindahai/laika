import { describe, expect, it } from "vitest";
import { applySeverityFloor, severityFloor, type SeverityFacts } from "../../lib/ai/severity";

const facts = (o: Partial<SeverityFacts> = {}): SeverityFacts => ({ animal_present: "yes", severity: "none", bleeding: false, breathing_difficulty: false, unable_to_stand: false, emaciated: false, visible_findings: [], ...o });

describe("severity floor", () => {
  it("breathing difficulty is CRITICAL", () => expect(severityFloor(facts({ breathing_difficulty: true })).floor).toBe("CRITICAL"));
  it("bleeding with a serious injury is CRITICAL; minor bleeding is HIGH", () => {
    expect(severityFloor(facts({ bleeding: true, severity: "severe" })).floor).toBe("CRITICAL");
    expect(severityFloor(facts({ bleeding: true, visible_findings: [{ severity: "severe" }] })).floor).toBe("CRITICAL");
    expect(severityFloor(facts({ bleeding: true, severity: "mild" })).floor).toBe("HIGH");
  });
  it("a severe finding or cannot stand is at least HIGH", () => {
    expect(severityFloor(facts({ visible_findings: [{ severity: "severe" }] })).floor).toBe("HIGH");
    expect(severityFloor(facts({ unable_to_stand: true })).floor).toBe("HIGH");
  });
  it("emaciated or moderate is at least WATCH; healthy is LOW", () => {
    expect(severityFloor(facts({ emaciated: true })).floor).toBe("WATCH");
    expect(severityFloor(facts({ severity: "moderate" })).floor).toBe("WATCH");
    expect(severityFloor(facts({ severity: "mild" })).floor).toBe("WATCH");
    expect(severityFloor(facts({ visible_findings: [{ severity: "mild" }] })).floor).toBe("WATCH");
    expect(severityFloor(facts()).floor).toBe("LOW");
  });
  it("a rejected photo has no floor", () => expect(severityFloor(facts({ animal_present: "no", breathing_difficulty: true })).floor).toBe("LOW"));
});

describe("applySeverityFloor", () => {
  it("raises a tier the model set too low, and says why", () => {
    const out = applySeverityFloor({ ...facts({ bleeding: true, severity: "severe" }), urgency: "WATCH" as const, urgency_reasons: ["limping"] });
    expect(out.urgency).toBe("CRITICAL");
    expect(out.urgency_reasons.at(-1)).toMatch(/Raised to CRITICAL by rule/);
  });
  it("never lowers", () => {
    const out = applySeverityFloor({ ...facts(), urgency: "CRITICAL" as const, urgency_reasons: [] });
    expect(out.urgency).toBe("CRITICAL");
  });
});

import { AssessOut } from "../../lib/ai/schemas";
import fs from "node:fs";
import path from "node:path";
describe("a blank assessment is a failure, not a LOW", () => {
  it("rejects an empty condition_summary so the app falls back to its rule triage", () => {
    const rec = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../fixtures/triage/recorded/dog.assess.json"), "utf8"));
    expect(AssessOut.safeParse({ ...rec, condition_summary: "  " }).success).toBe(false);
  });
});
