import { describe, expect, it } from "vitest";
import { jsonSchemaFor } from "../../lib/ai/jsonSchema";
import { AssessOut, QuestionsOut, RankOut } from "../../lib/ai/schemas";

const validAssess = {
  animal_present: "yes", rejection_code: null, species: "dog", condition_summary: "Appears to limp.", visible_signs: ["limp"], urgency: "HIGH",
  urgency_reasons: ["limp"], care_level: "veterinary_clinic", required_capabilities: ["orthopaedic"], act_within_hours: 6, red_flags: ["limp"], count: 1, age_class: "adult", size_class: "medium", image_quality: "good", bleeding: false, unable_to_stand: false, breathing_difficulty: false, emaciated: false, safety_flag: "none", confidence: 0.8, species_confidence: 0.9, tier_confidence: 0.8,
  needs_human_review: false, photo_matches_description: true, first_aid_card_id: "dog_injured",
};

describe("one schema for request and validation", () => {
  it("generates the request schema from the validator, with every field required and no extras", () => {
    for (const s of [AssessOut, QuestionsOut, RankOut]) {
      const j = jsonSchemaFor(s) as { required: string[]; properties: Record<string, unknown>; additionalProperties: boolean };
      expect(j.additionalProperties).toBe(false);
      expect([...j.required].sort()).toEqual(Object.keys(j.properties).sort());
      expect(JSON.stringify(jsonSchemaFor(s))).toBe(JSON.stringify(jsonSchemaFor(s)));
    }
  });
  it("accepts a valid reply", () => {
    expect(AssessOut.safeParse(validAssess).success).toBe(true);
  });
  it("rejects a reply with an extra field", () => {
    expect(AssessOut.safeParse({ ...validAssess, diagnosis: "x" }).success).toBe(false);
  });
  it("rejects a reply with a missing required field", () => {
    const { urgency: _u, ...rest } = validAssess;
    void _u;
    expect(AssessOut.safeParse(rest).success).toBe(false);
  });
  it("rejects an unknown enum value", () => {
    expect(AssessOut.safeParse({ ...validAssess, urgency: "MEDIUM" }).success).toBe(false);
  });
});

import { parseReply, schemaVersion } from "../../lib/ai/jsonSchema";
import { z } from "zod";
import { assessPrompt, questionsPrompt, RANK_SYSTEM } from "../../lib/ai/prompts/intake";
import { DISTANCE_WEIGHT_MIN, FIRST_AID_CARD_IDS, OPTIONS_MAX, QUESTION_COUNT, SPECIES, URGENCIES, WEIGHT_MAX } from "../../lib/ai/schemas";

type Node = { type?: string | string[]; properties?: Record<string, Node>; items?: Node; additionalProperties?: boolean; required?: string[]; enum?: string[] };
function objects(n: Node, path = "$"): [string, Node][] {
  const out: [string, Node][] = [];
  if (n.properties) {
    out.push([path, n]);
    for (const [k, v] of Object.entries(n.properties)) out.push(...objects(v, `${path}.${k}`));
  }
  if (n.items) out.push(...objects(n.items, `${path}[]`));
  return out;
}

describe("nested schema shape", () => {
  it("every object at every level forbids extra fields", () => {
    for (const s of [AssessOut, QuestionsOut, RankOut])
      for (const [path, n] of objects(jsonSchemaFor(s) as Node)) expect(n.additionalProperties, path).toBe(false);
  });
  it("carries the enum values to Gemini", () => {
    const j = jsonSchemaFor(AssessOut) as Node;
    expect(j.properties!.urgency.enum).toEqual([...URGENCIES]);
    expect(j.properties!.species.enum).toEqual([...SPECIES]);
    expect(j.properties!.first_aid_card_id.enum).toEqual([...FIRST_AID_CARD_IDS]);
  });
});

describe("parseReply: any problem is a model failure", () => {
  const S = z.object({ a: z.number() }).strict();
  it("ok", () => expect(parseReply('{"a":1}', S)).toEqual({ ok: true, data: { a: 1 } }));
  it("empty", () => expect(parseReply(undefined, S).ok).toBe(false));
  it("not json", () => expect(parseReply("sorry, here is your answer", S).ok).toBe(false));
  it("markdown fenced json", () => expect(parseReply('```json\n{"a":1}\n```', S).ok).toBe(false));
  it("extra field", () => expect(parseReply('{"a":1,"b":2}', S).ok).toBe(false));
  it("wrong type", () => expect(parseReply('{"a":"1"}', S).ok).toBe(false));
});

describe("schemaVersion", () => {
  it("is stable for one schema and changes when the shape changes", () => {
    expect(schemaVersion(AssessOut)).toBe(schemaVersion(AssessOut));
    expect(schemaVersion(AssessOut)).not.toBe(schemaVersion(RankOut));
    expect(schemaVersion(z.object({ a: z.string() }))).not.toBe(schemaVersion(z.object({ a: z.string(), b: z.string() })));
  });
});

describe("prompts quote the schema, they do not retype it", () => {
  it("questions prompt uses the schema bounds", () => {
    const p = questionsPrompt("x", []);
    expect(p).toContain(`${QUESTION_COUNT.min} to ${QUESTION_COUNT.max}`);
    expect(QUESTION_COUNT).toEqual({ min: 0, max: 4 });
    expect(p).toContain(`up to ${OPTIONS_MAX} options`);
  });
  it("assess prompt lists every species, urgency and first-aid card id", () => {
    const p = assessPrompt("x", "");
    for (const v of [...SPECIES, ...URGENCIES, ...FIRST_AID_CARD_IDS]) expect(p).toContain(v);
  });
  it("rank prompt quotes the weight limits", () => {
    expect(RANK_SYSTEM).toContain(`0 to ${WEIGHT_MAX}`);
    expect(RANK_SYSTEM).toContain(`at least ${DISTANCE_WEIGHT_MIN}`);
  });
});

describe("gate fields", () => {
  const rejected = { ...validAssess, animal_present: "no", rejection_code: "not_an_animal", species: "unknown", urgency: "LOW" };
  it("accepts a rejection, and leaves gate repair to normalizeGate (the rest of the reply is kept)", () => {
    expect(AssessOut.safeParse(rejected).success).toBe(true);
    expect(AssessOut.safeParse({ ...rejected, rejection_code: null }).success).toBe(true);
    expect(AssessOut.safeParse({ ...validAssess, rejection_code: "not_an_animal" }).success).toBe(true);
  });
  it("unsure carries no code", () => {
    expect(AssessOut.safeParse({ ...validAssess, animal_present: "unsure" }).success).toBe(true);
  });
  const q = { id: "q1", text: "Can it walk?", type: "yes_no", why: "mobility", priority: 1, required: false };
  const obs = { species_guess: "dog", visible_condition: "appears to limp", confidence: 0.8 };
  it("questions do not decide validity: any count is accepted, the gate pairing is repaired by normalizeGate", () => {
    const three = [q, { ...q, id: "q2" }, { ...q, id: "q3" }];
    expect(QuestionsOut.safeParse({ animal_present: "yes", rejection_code: null, urgency_estimate: "HIGH", observations: obs, questions: three }).success).toBe(true);
    expect(QuestionsOut.safeParse({ animal_present: "yes", rejection_code: null, urgency_estimate: "HIGH", observations: obs, questions: [] }).success).toBe(true);
    expect(QuestionsOut.safeParse({ animal_present: "no", rejection_code: "not_an_animal", urgency_estimate: "HIGH", observations: obs, questions: three }).success).toBe(true);
  });
});

describe("assess schema: capabilities and safety are closed lists", () => {
  it("rejects a free-text capability and a free-text safety warning", () => {
    expect(AssessOut.safeParse({ ...validAssess, required_capabilities: ["vehicle"] }).success).toBe(false);
    expect(AssessOut.safeParse({ ...validAssess, safety_flag: "Stay away, it may bite you" }).success).toBe(false);
  });
});
