import { z } from "zod";
import { ANIMAL_PRESENT, REJECTION_CODES } from "./gate";

// Shapes shared by the AI routes and the browser. No secrets here.
// Inputs are .strict(): a field the schema does not list (a name, a phone number, coordinates) is
// refused, so personal data cannot be sent to Gemini by accident.

export const URGENCIES = ["CRITICAL", "HIGH", "WATCH", "LOW"] as const;
export const SPECIES = ["dog", "cat", "cow", "bird", "snake", "other", "unknown"] as const; // "unknown" only when no animal is visible
export const QUESTION_COUNT = { min: 3, max: 5 } as const;
export const OPTIONS_MAX = 5;
// Limits on the ranking weights. autoDispatch re-checks them, and the rank prompt quotes them.
export const WEIGHT_MAX = 60;
export const DISTANCE_WEIGHT_MIN = 10;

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

// The gate: does the photo show an animal? Only "no" rejects (see gate.ts). With "no" the reply carries a
// rejection code; otherwise no code. Questions are ignored on a rejection, and fewer than the usual
// number is fine: the app then falls back to its own static questions.
const gate = {
  animal_present: z.enum(ANIMAL_PRESENT),
  rejection_code: z.enum(REJECTION_CODES).nullable(),
};
const gateConsistent = (v: { animal_present: string; rejection_code: string | null }) => (v.animal_present === "no") === (v.rejection_code !== null);

export const QuestionsOut = z.object({
  ...gate,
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
        why: z.string().max(200),
      }).strict(),
    )
    .max(QUESTION_COUNT.max),
}).strict().refine(gateConsistent, { message: "rejection_code must be set exactly when animal_present is no" })
export type AiQuestions = z.infer<typeof QuestionsOut>;
export type AiQuestion = AiQuestions["questions"][number];

export const AssessOut = z.object({
  ...gate,
  species: z.enum(SPECIES),
  condition_summary: z.string().max(500),
  visible_signs: z.array(z.string().max(160)).max(8),
  urgency: z.enum(URGENCIES),
  urgency_reasons: z.array(z.string().max(200)).max(6),
  care_level: z.enum(CARE_LEVELS),
  required_capabilities: z.array(z.string().max(80)).max(6),
  confidence: z.number().min(0).max(1),
  needs_human_review: z.boolean(),
  photo_matches_description: z.boolean(),
  first_aid_card_id: z.enum(FIRST_AID_CARD_IDS),
}).strict().refine(gateConsistent, { message: "rejection_code must be set exactly when animal_present is no" });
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

export const RankOut = z.object({
  weights: z.object({
    distance: z.number().int(),
    capability: z.number().int(),
    availability: z.number().int(),
    volunteers: z.number().int(),
    reviews: z.number().int(),
    past: z.number().int(),
  }).strict(),
  rationale: z.string().max(300),
  reasons: z.array(z.object({ id: z.string().max(3), reason: z.string().max(160) }).strict()).max(30),
}).strict();
export type RankResult = z.infer<typeof RankOut>;
