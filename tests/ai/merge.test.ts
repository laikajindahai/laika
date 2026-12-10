import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { aiNeedsConfirm, mergeAssessment } from "../../lib/ai/merge";
import { triage } from "../../lib/triage";
import type { AiAssessResult } from "../../lib/ai/schemas";

const rec = (id: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../fixtures/triage/recorded/${id}.assess.json`), "utf8")) as AiAssessResult;
const rule = (description: string) => triage({ description, answers: {}, location: { landmark: "x" }, sos: false });

describe("mergeAssessment floors", () => {
  it("a blurry photo the model is not confident about is never below HIGH, and goes to a person", () => {
    // The conditions under test are set here, not taken from one model run (the live answer varies: LOW one run, WATCH the next).
    const ai: AiAssessResult = { ...rec("dog-blurry"), urgency: "LOW", confidence: 0.5, tier_confidence: 0.5 };
    const { result, record } = mergeAssessment(rule("dog"), ai, "m");
    expect(["CRITICAL", "HIGH"]).toContain(result.urgency);
    expect(record?.needs_human_review).toBe(true);
    expect(aiNeedsConfirm(record)).toBe(true);
  });
  it("'unsure' about the animal gets the same floor even when the model is confident", () => {
    const ai: AiAssessResult = { ...rec("dog"), animal_present: "unsure", confidence: 0.9, tier_confidence: 0.9, urgency: "LOW" };
    const { result, record } = mergeAssessment(rule("dog"), ai, "m");
    expect(["CRITICAL", "HIGH"]).toContain(result.urgency);
    expect(record?.needs_human_review).toBe(true);
  });
  it("a confident healthy dog is left alone", () => {
    const ai: AiAssessResult = { ...rec("dog"), animal_present: "yes", confidence: 0.95, tier_confidence: 0.95, urgency: "LOW", needs_human_review: false };
    const { record } = mergeAssessment(rule("dog"), ai, "m");
    expect(record?.needs_human_review).toBe(false);
  });
  it("the AI never lowers the rule-based urgency", () => {
    const ai: AiAssessResult = { ...rec("dog"), urgency: "LOW", confidence: 0.95, tier_confidence: 0.95 };
    const r = rule("dog hit by a car, bleeding badly, cannot stand");
    expect(mergeAssessment(r, ai, "m").result.urgency).toBe(r.urgency);
  });
});

describe("when Gemini could not answer", () => {
  it("the case title and summary never mention the AI", () => {
    const rule = triage({ description: "some animal lying near the gate", answers: {}, location: { landmark: "" } });
    const { result, record } = mergeAssessment(rule, null, "", undefined, true);
    expect(record).toBeUndefined();
    expect(`${result.speciesLabel ?? ""} ${result.summary}`).not.toMatch(/AI unavailable/i);
  });
});
