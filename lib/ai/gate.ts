// The animal gate. Gemini says whether the photo shows an animal; this file decides what the app does.
// animal_present is three-valued on purpose. A boolean would either summarise a mug (false positive)
// or reject a dark photo of a real injured dog (false negative, the worse one). Only "no" rejects.

export const ANIMAL_PRESENT = ["yes", "no", "unsure"] as const;
export type AnimalPresent = (typeof ANIMAL_PRESENT)[number];

export const REJECTION_CODES = [
  "not_an_animal",
  "no_animal_visible",
  "person_only",
  "screenshot_or_document",
  "illustration_or_ai_image",
  "unreadable_image",
] as const;
export type RejectionCode = (typeof REJECTION_CODES)[number];

export type GateAction = "reject" | "review" | "continue";

// reject: no case is created and no questions are asked. review: the case is created, flagged for a
// person, at HIGH or above. continue: normal triage. Without a photo there is nothing to gate.
export function gateAction(present: AnimalPresent, hasPhoto: boolean): GateAction {
  if (!hasPhoto) return "continue";
  if (present === "no") return "reject";
  if (present === "unsure") return "review";
  return "continue";
}

// Fixed copy per code, never model-written, so it is short, kind and the same every time.
export const REJECTION_MAX_CHARS = 140;
type Lang = "en" | "hi" | "kn";
export const REJECTION_COPY: Record<RejectionCode, Record<Lang, string>> = {
  not_an_animal: {
    en: "This doesn't look like an animal photo. Please upload a photo of the animal itself.",
    hi: "यह जानवर की फ़ोटो नहीं लगती। कृपया जानवर की ही फ़ोटो भेजें।",
    kn: "ಇದು ಪ್ರಾಣಿಯ ಫೋಟೋ ಅಲ್ಲ ಅನಿಸುತ್ತದೆ. ದಯವಿಟ್ಟು ಪ್ರಾಣಿಯ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
  },
  no_animal_visible: {
    en: "We can't see an animal in this photo. Try again with the animal in the frame.",
    hi: "इस फ़ोटो में जानवर नहीं दिख रहा। जानवर को फ़्रेम में रखकर दोबारा भेजें।",
    kn: "ಈ ಫೋಟೋದಲ್ಲಿ ಪ್ರಾಣಿ ಕಾಣಿಸುತ್ತಿಲ್ಲ. ಪ್ರಾಣಿ ಫ್ರೇಮ್‌ನಲ್ಲಿರುವಂತೆ ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
  person_only: {
    en: "We can't see an animal in this photo. Try again with the animal in the frame.",
    hi: "इस फ़ोटो में जानवर नहीं दिख रहा। जानवर को फ़्रेम में रखकर दोबारा भेजें।",
    kn: "ಈ ಫೋಟೋದಲ್ಲಿ ಪ್ರಾಣಿ ಕಾಣಿಸುತ್ತಿಲ್ಲ. ಪ್ರಾಣಿ ಫ್ರೇಮ್‌ನಲ್ಲಿರುವಂತೆ ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
  screenshot_or_document: {
    en: "Please upload the photo itself, not a screenshot.",
    hi: "कृपया स्क्रीनशॉट नहीं, असली फ़ोटो भेजें।",
    kn: "ದಯವಿಟ್ಟು ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಲ್ಲ, ನೇರ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
  },
  illustration_or_ai_image: {
    en: "Please upload a real photo of the animal.",
    hi: "कृपया जानवर की असली फ़ोटो भेजें।",
    kn: "ದಯವಿಟ್ಟು ಪ್ರಾಣಿಯ ನಿಜವಾದ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
  },
  unreadable_image: {
    en: "This photo is too dark or blurry to read. Please upload a clearer one.",
    hi: "यह फ़ोटो बहुत धुंधली या अंधेरी है। कृपया साफ़ फ़ोटो भेजें।",
    kn: "ಈ ಫೋಟೋ ತುಂಬಾ ಮಂದ ಅಥವಾ ಕತ್ತಲೆಯಾಗಿದೆ. ದಯವಿಟ್ಟು ಸ್ಪಷ್ಟವಾದ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
  },
};

export function rejectionMessage(code: RejectionCode | null | undefined, lang = "en-IN"): string {
  const l: Lang = lang.startsWith("hi") ? "hi" : lang.startsWith("kn") ? "kn" : "en";
  return REJECTION_COPY[code ?? "not_an_animal"][l];
}

// Checks made in the browser before any model call: cheaper, faster, keeps the model's codes clean.
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export function precheckPhoto(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) return "Please choose a photo file.";
  if (file.size > MAX_PHOTO_BYTES) return "This photo is too large. Please choose one under 15 MB.";
  return null;
}

// Repairs a gate reply instead of throwing the whole assessment away, so the rest of it (species,
// urgency, review flag) is kept:
//  - without a photo there is nothing to gate: the answer becomes "yes" with no code, so a text-only
//    report is never rejected and never gets the photo-only "unsure" floor;
//  - "no" without a rejection code cannot be shown to the citizen, so it becomes "unsure" (a person looks);
//  - a rejection code on a "yes" or "unsure" is dropped.
export function normalizeGate<T extends { animal_present: AnimalPresent; rejection_code: RejectionCode | null }>(d: T, hasPhoto: boolean): T {
  if (!hasPhoto) return { ...d, animal_present: "yes", rejection_code: null };
  if (d.animal_present === "no" && d.rejection_code === null) return { ...d, animal_present: "unsure" };
  if (d.animal_present !== "no" && d.rejection_code !== null) return { ...d, rejection_code: null };
  return d;
}
