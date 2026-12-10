import { describe, expect, it } from "vitest";
import { MAX_QUESTIONS, MAX_QUESTIONS_CRITICAL, MAX_REQUIRED, normalizeQuestions, type RawQuestion } from "../../lib/ai/questions";
import { requiredSafety, safetyMessage } from "../../lib/ai/safety";

const q = (id: string, text: string, over: Partial<RawQuestion> = {}): RawQuestion => ({ id, text, type: "yes_no", why: "changes who is sent first", priority: 2, required: false, ...over });

describe("normalizeQuestions", () => {
  it("zero questions is a valid answer", () => expect(normalizeQuestions([], "HIGH")).toEqual([]));
  it("caps at 4, and at 2 for a critical case", () => {
    const many = ["a1", "b2", "c3", "d4", "e5", "f6"].map((id, i) => q(id, `Question number ${i} here?`));
    expect(normalizeQuestions(many, "HIGH")).toHaveLength(MAX_QUESTIONS);
    expect(normalizeQuestions(many, "CRITICAL")).toHaveLength(MAX_QUESTIONS_CRITICAL);
  });
  it("keeps the highest priority questions when it has to cut", () => {
    const out = normalizeQuestions([q("a", "Third thing?", { priority: 3 }), q("b", "First thing?", { priority: 1 }), q("c", "Second thing?", { priority: 2 })], "CRITICAL");
    expect(out.map((x) => x.id)).toEqual(["b", "c"]);
  });
  it("at most 3 required, extras become optional", () => {
    const five = Array.from({ length: 4 }, (_, i) => q(`q${i}`, `Distinct question ${i}?`, { required: true }));
    const out = normalizeQuestions(five, "HIGH");
    expect(out.filter((x) => x.required)).toHaveLength(MAX_REQUIRED);
  });
  it("drops what the photo already shows or that only satisfies curiosity", () => {
    const out = normalizeQuestions(
      [q("a", "Please describe the injury."), q("b", "What kind of animal is it?"), q("c", "Is it vaccinated?"), q("d", "Is it bleeding?"), q("e", "Is the dog still on the road?")],
      "HIGH",
    );
    expect(out.map((x) => x.id)).toEqual(["e"]);
  });
  it("drops questions over 12 words and duplicates, and choice questions with no choices", () => {
    const long = "Can you please tell us whether the animal is still lying there right now today?";
    const out = normalizeQuestions([q("a", long), q("b", "Is it still there?"), q("c", "is it still there"), q("d", "Which side?", { type: "choice", options: [] })], "HIGH");
    expect(out.map((x) => x.id)).toEqual(["b"]);
  });
  it("trims the admin-facing reason to 15 words", () => {
    const out = normalizeQuestions([q("a", "Is it still there?", { why: Array.from({ length: 30 }, (_, i) => `w${i}`).join(" ") })], "HIGH");
    expect(out[0].why.split(" ")).toHaveLength(15);
  });
});

describe("requiredSafety", () => {
  const base = { species: "dog", animal_present: "yes", unable_to_stand: false, first_aid_card_id: "dog_injured", safety_flag: "none" as const };
  it("a snake always means do not approach, whatever the model flagged", () => {
    expect(requiredSafety({ ...base, species: "snake" })).toBe("do_not_approach");
    expect(requiredSafety({ ...base, first_aid_card_id: "snake_sighting" })).toBe("do_not_approach");
  });
  it("a cow that cannot stand means do not approach", () => {
    expect(requiredSafety({ ...base, species: "cow", unable_to_stand: true })).toBe("do_not_approach");
    expect(requiredSafety({ ...base, first_aid_card_id: "cow_down" })).toBe("do_not_approach");
  });
  it("keeps the model's flag otherwise (aggressive dog, road)", () => {
    expect(requiredSafety({ ...base, safety_flag: "do_not_approach" })).toBe("do_not_approach");
    expect(requiredSafety({ ...base, safety_flag: "traffic_hazard" })).toBe("traffic_hazard");
    expect(requiredSafety(base)).toBe("none");
  });
  it("a rejected photo carries no warning", () => expect(requiredSafety({ ...base, species: "snake", animal_present: "no" })).toBe("none"));
  it("warning text is fixed copy", () => {
    expect(safetyMessage("do_not_approach")).toMatch(/Do not touch/);
    expect(safetyMessage("none")).toBeNull();
    expect(safetyMessage(undefined)).toBeNull();
  });
});

import { check, questionRules } from "../eval/check";
describe("eval checker", () => {
  it("flags too many questions, too many required, long text and a missing reason", () => {
    const mk = (n: number, over = {}) => Array.from({ length: n }, (_, i) => ({ text: `Is it there ${i}?`, why: "changes dispatch", required: true, ...over }));
    expect(questionRules({ urgency_estimate: "HIGH", questions: mk(4) })).toEqual(["more than 3 required questions"]);
    expect(questionRules({ urgency_estimate: "CRITICAL", questions: mk(3, { required: false }) })).toEqual(["3 questions, at most 2"]);
    expect(questionRules({ urgency_estimate: "HIGH", questions: mk(1, { why: "" }) })[0]).toMatch(/why missing/);
  });
  it("flags a CRITICAL case that can wait a day", () => {
    expect(check("assess", { animal_present: "yes", urgency: "CRITICAL", act_within_hours: 24 }, {})).toHaveLength(1);
  });
});

import { safetyForCase } from "../../lib/ai/safety";
describe("review fixes", () => {
  it("a question with a blank reason is not asked", () => {
    expect(normalizeQuestions([q("a", "Is it still there?", { why: "   " }), q("b", "Can you stay with it?")], "HIGH").map((x) => x.id)).toEqual(["b"]);
  });
  it("the safety note follows the merged case, so a snake gets it even when the AI was unavailable", () => {
    expect(safetyForCase({ species: "snake", firstAidScriptId: "generic_injured" })).toBe("do_not_approach");
    expect(safetyForCase({ species: "dog", firstAidScriptId: "cow_down" })).toBe("do_not_approach");
    expect(safetyForCase({ species: "dog", firstAidScriptId: "dog_injured", ai: { safety_flag: "traffic_hazard" } })).toBe("traffic_hazard");
    expect(safetyForCase({ species: "dog", firstAidScriptId: "dog_injured" })).toBe("none");
  });
});
