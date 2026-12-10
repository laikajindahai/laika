import { z } from "zod";
import { ANIMAL_PRESENT, REJECTION_CODES } from "./gate";
import { PROFILE_NAMES } from "../dispatchConfig";
import { MAX_QUESTIONS } from "./questions";
import { SAFETY_FLAGS } from "./safety";
import { SEVERITIES } from "./severity";

// Shapes shared by the AI routes and the browser. No secrets here.
// Inputs are .strict(): a field the schema does not list (a name, a phone number, coordinates) is
// refused, so personal data cannot be sent to Gemini by accident.

export const URGENCIES = ["CRITICAL", "HIGH", "WATCH", "LOW"] as const;
export const SPECIES = ["dog", "cat", "cow", "bird", "snake", "other", "unknown"] as const; // "unknown" only when no animal is visible
// Questions asked: 0 to 4 (zero is valid). The schema allows a few more, and normalizeQuestions cuts the
// list down, so one extra question never throws away a whole assessment.
export const QUESTION_COUNT = { min: 0, max: MAX_QUESTIONS } as const;
const QUESTIONS_SCHEMA_MAX = 6;
export const OPTIONS_MAX = 5;
// Limits on a weight profile. autoDispatch.validWeights checks them; the profiles themselves are in dispatchConfig.
export const WEIGHT_MAX = 60;
export const DISTANCE_WEIGHT_MIN = 10;

// What a clinic must be able to do. Matched against hospital and org services in dispatch.
export const CAPABILITIES = [
  "general_practice",
  "surgery",
  "orthopaedic",
  "ophthalmology",
  "wound_care",
  "neonatal",
  "large_animal",
  "avian",
  "exotic",
  "antivenom",
  "isolation_infectious",
  "euthanasia_assessment", // flags that a human must decide: the AI never recommends it (tier 3)
] as const;
export const AGE_CLASSES = ["neonate", "juvenile", "adult", "senior", "unknown"] as const;
export const SIZE_CLASSES = ["small", "medium", "large", "unknown"] as const;
export const IMAGE_QUALITY = ["good", "usable", "poor"] as const;

export const FIRST_AID_CARD_IDS = [
  "dog_injured",
  "dog_watch",
  "cat_injured",
  "kitten_alone",
  "cow_down",
  "bird_injured",
  "snake_sighting",
  "bite_wash",
  "dead_animal",
  "generic_injured",
  "generic_watch",
  "cruelty_evidence",
] as const;

export const CARE_LEVELS = [
  "first_aid_and_shelter",
  "veterinary_clinic",
  "emergency_hospital",
  "wildlife_specialist",
  "snake_handler",
  "other",
] as const;
export type CareLevel = (typeof CARE_LEVELS)[number];

export const CARE_LEVEL_LABEL: Record<CareLevel, string> = {
  first_aid_and_shelter: "First aid and shelter",
  veterinary_clinic: "Veterinary clinic",
  emergency_hospital: "Emergency hospital",
  wildlife_specialist: "Wildlife specialist",
  snake_handler: "Snake handler",
  other: "Other",
};

const photo = z.object({ mime: z.literal("image/jpeg"), data: z.string().max(2_900_000) }).strict();

export const QuestionsIn = z
  .object({
    description: z.string().max(1500),
    photo: photo.optional(),
    // Facts the citizen already gave, so the model does not ask for them again.
    known: z.array(z.string().max(200)).max(10).optional(),
  })
  .strict();
export type QuestionsInput = z.infer<typeof QuestionsIn>;

export const AssessIn = z
  .object({
    description: z.string().max(1500),
    photo: photo.optional(),
    answers: z.array(z.object({ question: z.string().max(300), answer: z.string().max(300) }).strict()).max(8),
  })
  .strict();
export type AssessInput = z.infer<typeof AssessIn>;

// The gate: does the photo show an animal? Only "no" rejects (see gate.ts). Replies that break the
// "code only with no" pairing are repaired by normalizeGate, not rejected.
// With "no" the reply carries a rejection code; otherwise no code. Questions are ignored on a rejection, and fewer than the usual
// number is fine: the app then falls back to its own static questions.
const gate = {
  animal_present: z.enum(ANIMAL_PRESENT),
  rejection_code: z.enum(REJECTION_CODES).nullable(),
};

export const QuestionsOut = z.object({
  ...gate,
  urgency_estimate: z.enum(URGENCIES), // lets the app cap a CRITICAL case at 2 safety questions
  observations: z.object({
    species_guess: z.string().max(80),
    visible_condition: z.string().max(400),
    confidence: z.number().min(0).max(1),
  }).strict(),
  questions: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        text: z.string().min(3).max(200),
        type: z.enum(["yes_no", "choice", "text"]),
        options: z.array(z.string().max(80)).max(OPTIONS_MAX).optional(),
        why: z.string().max(200), // what decision the answer changes (admin-facing, trimmed to 15 words)
        priority: z.number().int().min(1).max(3),
        required: z.boolean(),
      }).strict(),
    )
    .max(QUESTIONS_SCHEMA_MAX),
}).strict();
export type AiQuestions = z.infer<typeof QuestionsOut>;
export type AiQuestion = AiQuestions["questions"][number];

export const AssessOut = z.object({
  ...gate,
  species: z.enum(SPECIES),
  condition_summary: z.string().trim().min(1).max(500), // a blank reply is a model failure, not a "nothing wrong"
  visible_signs: z.array(z.string().max(160)).max(8),
  // Severity: overall, and per visible finding. Code raises the urgency from these (severity.ts).
  visible_findings: z
    .array(z.object({ finding: z.string().max(120), body_part: z.string().max(60), severity: z.enum(["mild", "moderate", "severe"]) }).strict())
    .max(6),
  bleeding: z.boolean(),
  unable_to_stand: z.boolean(),
  breathing_difficulty: z.boolean(),
  emaciated: z.boolean(),
  // Gemini writes fields in schema order: it looks (signs, findings, the four checks) before it grades.
  severity: z.enum(SEVERITIES),
  urgency: z.enum(URGENCIES),
  urgency_reasons: z.array(z.string().max(200)).max(6),
  care_level: z.enum(CARE_LEVELS),
  required_capabilities: z.array(z.enum(CAPABILITIES)).max(6),
  act_within_hours: z.number().min(0).max(168),
  red_flags: z.array(z.string().max(160)).max(6),
  count: z.number().int().min(1).max(50),
  age_class: z.enum(AGE_CLASSES),
  size_class: z.enum(SIZE_CLASSES),
  image_quality: z.enum(IMAGE_QUALITY),
  is_screenshot: z.boolean(), // a screenshot, a photo of a screen, or a forwarded post: never rejected if it shows an animal, always checked by a person
  safety_flag: z.enum(SAFETY_FLAGS), // the model only flags; the warning words are fixed in safety.ts
  confidence: z.number().min(0).max(1), // overall
  species_confidence: z.number().min(0).max(1),
  tier_confidence: z.number().min(0).max(1),
  needs_human_review: z.boolean(),
  photo_matches_description: z.boolean(),
  first_aid_card_id: z.enum(FIRST_AID_CARD_IDS),
}).strict();
export type AiAssessResult = z.infer<typeof AssessOut>;

// What the case keeps: the advisory result plus which model said it and when.
export interface AiAssessmentRecord extends AiAssessResult {
  model: string;
  at: string; // ISO
  prompt_version?: string;
  schema_version?: string;
}

export type AiReply<T> = { ok: true; data: T; model: string; prompt_version: string; schema_version: string } | { ok: false; reason: string };

// ---- Dispatch ranking (anonymous): the model only sees labels and numbers ----
export const FACTOR_KEYS = ["distance", "capability", "availability", "volunteers", "reviews", "past"] as const;
const factor = z.number().min(0).max(100);
const factorsSchema = z.object({ distance: factor, capability: factor, availability: factor, volunteers: factor, reviews: factor, past: factor }).strict();

export const RankIn = z
  .object({
    urgency: z.enum(["CRITICAL", "HIGH", "WATCH", "LOW"]),
    care_level: z.enum(CARE_LEVELS),
    capabilities: z.array(z.string().max(80)).max(6),
    radius_km: z.number().min(1).max(100),
    candidates: z.array(z.object({ id: z.string().regex(/^[A-Z]{1,2}$/), factors: factorsSchema }).strict()).min(1).max(30),
  })
  .strict();
export type RankInput = z.infer<typeof RankIn>;

// Gemini names a profile; it never returns numbers. The weights come from lib/dispatchConfig.ts.
export const RankOut = z.object({
  profile: z.enum(PROFILE_NAMES),
  rationale: z.string().max(300),
  reasons: z.array(z.object({ id: z.string().max(3), reason: z.string().max(160) }).strict()).max(30),
}).strict();
export type RankResult = z.infer<typeof RankOut>;
