import { describe, expect, it } from "vitest";
import { REJECTION_CODES, REJECTION_COPY, REJECTION_MAX_CHARS, gateAction, precheckPhoto, rejectionMessage } from "../../lib/ai/gate";

describe("gateAction", () => {
  it("rejects only a photo that clearly shows no animal", () => {
    expect(gateAction("no", true)).toBe("reject");
  });
  it("never rejects an unsure photo (blurry, dark, screenshot of an animal): it goes to a person", () => {
    expect(gateAction("unsure", true)).toBe("review");
  });
  it("continues when an animal is visible", () => {
    expect(gateAction("yes", true)).toBe("continue");
  });
  it("never gates a text-only report, whatever the model said", () => {
    for (const p of ["yes", "no", "unsure"] as const) expect(gateAction(p, false)).toBe("continue");
  });
});

describe("rejection copy", () => {
  const BLAME = /\b(you (did|failed|should have)|wrong|invalid|error|failed|fault|mistake|bad)\b/i;
  for (const code of REJECTION_CODES)
    for (const lang of ["en", "hi", "kn"] as const)
      it(`${code}/${lang} is short, non-blaming and says what to do`, () => {
        const m = REJECTION_COPY[code][lang];
        expect(m.length).toBeLessThanOrEqual(REJECTION_MAX_CHARS);
        expect(m).not.toMatch(BLAME);
        expect(m.length).toBeGreaterThan(10);
      });
  it("picks the language from the speech code and falls back to English", () => {
    expect(rejectionMessage("not_an_animal", "hi-IN")).toBe(REJECTION_COPY.not_an_animal.hi);
    expect(rejectionMessage("not_an_animal", "kn-IN")).toBe(REJECTION_COPY.not_an_animal.kn);
    expect(rejectionMessage(null)).toBe(REJECTION_COPY.not_an_animal.en);
  });
});

describe("precheckPhoto", () => {
  it("refuses a non-image and an oversized file before any model call", () => {
    expect(precheckPhoto({ type: "application/pdf", size: 10 })).not.toBeNull();
    expect(precheckPhoto({ type: "image/jpeg", size: 20 * 1024 * 1024 })).not.toBeNull();
    expect(precheckPhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
  });
});
