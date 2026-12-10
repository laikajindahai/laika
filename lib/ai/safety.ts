// Safety warnings are never written by the model. The model only sets a flag; the words are fixed here
// (to be reviewed by a vet before launch) and some flags are forced by code from other fields.

export const SAFETY_FLAGS = ["none", "do_not_approach", "traffic_hazard"] as const;
export type SafetyFlag = (typeof SAFETY_FLAGS)[number];

export const SAFETY_COPY: Record<Exclude<SafetyFlag, "none">, string> = {
  do_not_approach: "Keep your distance. Do not touch, chase or corner the animal.",
  traffic_hazard: "Stay clear of traffic. Do not step onto the road.",
};

interface SafetyInput {
  species: string;
  animal_present: string;
  unable_to_stand: boolean;
  first_aid_card_id: string;
  safety_flag: SafetyFlag;
}

// A snake, a monkey or a large animal in distress always gets "do not approach", whatever the model said.
// A dead animal is never touched; if the model saw a road it set traffic_hazard and that is kept.
export function requiredSafety(a: SafetyInput): SafetyFlag {
  if (a.animal_present === "no") return "none";
  if (a.species === "snake" || a.first_aid_card_id === "snake_sighting") return "do_not_approach";
  if (a.species === "cow" && a.unable_to_stand) return "do_not_approach";
  if (a.first_aid_card_id === "cow_down") return "do_not_approach";
  return a.safety_flag;
}

export function safetyMessage(flag: SafetyFlag | undefined): string | null {
  return flag && flag !== "none" ? SAFETY_COPY[flag] : null;
}

// The warning for a saved case. It looks at the merged case, not only the AI result, so a snake or a cow down
// still gets "do not approach" when the AI was unavailable or named a different species than the rule triage.
export function safetyForCase(c: { species: string; firstAidScriptId: string; ai?: { safety_flag?: SafetyFlag } }): SafetyFlag {
  if (c.species === "snake" || c.firstAidScriptId === "snake_sighting" || c.firstAidScriptId === "cow_down") return "do_not_approach";
  return c.ai?.safety_flag ?? "none";
}
