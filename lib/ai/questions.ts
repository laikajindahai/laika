// Rules for the follow-up questions, enforced in code because a prompt alone cannot guarantee them
// (and Gemini ignores length limits in the schema). The questions go to the citizen one at a time.

export const MAX_QUESTIONS = 4; // brief: 0 to 4. Zero is a valid answer when the photo and the pin already say enough.
export const MAX_QUESTIONS_CRITICAL = 2; // a critical case asks only about immediate safety and access
export const MAX_REQUIRED = 3;
export const MAX_QUESTION_WORDS = 12;
export const MAX_WHY_WORDS = 15;

export interface RawQuestion {
  id: string;
  text: string;
  type: "yes_no" | "choice" | "text";
  options?: string[];
  why: string; // what decision the answer changes (admin-facing)
  priority: number; // 1 = most important
  required: boolean;
}

// Things the photo already answers, or that only satisfy curiosity or ask for a diagnosis.
const PHOTO_ANSWERS = /\b(describe (the|its|his|her) (injur|wound|condition)|what (kind|type|sort) of (animal|dog|cat)|what animal|what species|how old|age of|vaccinat|breed|is it bleeding|what is wrong|what happened to)/i;

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean);
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9ऀ-෿ ]/g, "").replace(/\s+/g, " ").trim();

export function normalizeQuestions<Q extends RawQuestion>(qs: Q[], urgency: "CRITICAL" | "HIGH" | "WATCH" | "LOW"): Q[] {
  const seen = new Set<string>();
  const kept = qs
    .filter((q) => q.text.trim().length > 0)
    .filter((q) => words(q.text).length <= MAX_QUESTION_WORDS)
    .filter((q) => !PHOTO_ANSWERS.test(q.text))
    // Every question must say which decision its answer changes; one without a reason is not asked.
    .filter((q) => q.why.trim().length > 0)
    .filter((q) => {
      const k = norm(q.text);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    // A choice question needs choices; without them it cannot be answered, so drop it.
    .filter((q) => q.type !== "choice" || (q.options ?? []).length >= 2)
    .sort((a, b) => a.priority - b.priority);
  const cap = urgency === "CRITICAL" ? MAX_QUESTIONS_CRITICAL : MAX_QUESTIONS;
  let required = 0;
  return kept.slice(0, cap).map((q) => {
    const isRequired = q.required && required < MAX_REQUIRED;
    if (isRequired) required++;
    return { ...q, required: isRequired, why: words(q.why).slice(0, MAX_WHY_WORDS).join(" "), options: q.options?.slice(0, 5) };
  });
}
