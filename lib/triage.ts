import { routeService } from "./routing";
import type { Location, ServiceType, Species, Urgency } from "./types";

// Scripted triage for the demo. No AI or network call. Rules follow PRD 6:
// over-triage on purpose, facts-only summary, never a diagnosis.

export const SPECIES_LABEL: Record<Species, string> = {
  dog: "Dog",
  cat: "Cat",
  cow: "Cow",
  bird: "Bird",
  snake: "Snake",
  other: "Animal (species not confirmed)",
};

export const SPECIES_EMOJI: Record<Species, string> = {
  dog: "🐕",
  cat: "🐈",
  cow: "🐄",
  bird: "🦅",
  snake: "🐍",
  other: "🐾",
};

export interface QuestionOption {
  value: string;
  label: string;
  score: number; // urgency points
  param?: string; // fact recorded when picked
}

export interface Question {
  id: string;
  text: string;
  options: QuestionOption[];
}

const yesNo = (yesScore: number, yesParam: string, noScore = 0, noParam?: string): QuestionOption[] => [
  { value: "yes", label: "Yes", score: yesScore, param: yesParam },
  { value: "no", label: "No", score: noScore, param: noParam },
  { value: "unsure", label: "Not sure", score: 1 },
];

// Two tap-answer questions per species (PRD 5.2).
const QUESTIONS: Record<Species, Question[]> = {
  dog: [
    { id: "mobile", text: "Can it stand and walk?", options: yesNo(0, "", 3, "Cannot stand or walk (reporter)") },
    { id: "danger", text: "Is it bleeding or in traffic?", options: yesNo(3, "Bleeding or in traffic (reporter)") },
  ],
  cat: [
    { id: "kitten", text: "Is it a kitten, alone?", options: yesNo(1, "Young animal alone (reporter)") },
    { id: "hurt", text: "Does it look hurt?", options: yesNo(2, "Looks hurt (reporter)") },
  ],
  cow: [
    { id: "road", text: "Is it on a road or highway?", options: yesNo(2, "On road or highway (reporter)") },
    { id: "stand", text: "Can it stand up?", options: yesNo(0, "", 3, "Cannot stand (reporter)") },
  ],
  bird: [
    { id: "fly", text: "Can it fly?", options: yesNo(0, "", 2, "Cannot fly (reporter)") },
    { id: "string", text: "Is it tangled in string or kite thread?", options: yesNo(2, "Tangled in string (reporter)") },
  ],
  snake: [
    { id: "inside", text: "Is it inside a home or shop?", options: yesNo(1, "Inside a building (reporter)") },
    { id: "bitten", text: "Has anyone been bitten?", options: yesNo(4, "Bite reported (reporter)") },
  ],
  other: [
    { id: "mobile", text: "Is it moving?", options: yesNo(0, "", 3, "Not moving (reporter)") },
    { id: "danger", text: "Is it in danger right now?", options: yesNo(3, "In immediate danger (reporter)") },
  ],
};

export function questionsFor(species: Species): Question[] {
  return QUESTIONS[species];
}

const SPECIES_WORDS: [Species, RegExp][] = [
  // Hindi and Kannada: transliterated words, plus the scripts (\b only works for ASCII).
  ["cow", /\b(cow|cattle|bull|calf|buffalo|ox|gaay|gai|hasu)\b|गाय|ಹಸು/],
  ["snake", /\b(snake|cobra|python|viper|saanp|saap|havu)\b|सांप|साँप|ಹಾವು/],
  ["bird", /\b(bird|kite|crow|pigeon|parrot|eagle|owl|manja|sparrow|chidiya|pakshi|hakki)\b|चिड़िया|पक्षी|ಹಕ್ಕಿ/],
  ["cat", /\b(cat|kitten|kitty|billi|bekku)\b|बिल्ली|ಬೆಕ್ಕು/],
  ["dog", /\b(dog|puppy|pup|stray|kutta|kutte|kuttey|nayi)\b|कुत्ता|कुत्ते|ನಾಯಿ/],
];

export function detectSpecies(description: string, fileName = ""): Species {
  const hay = `${description} ${fileName}`.toLowerCase();
  for (const [sp, re] of SPECIES_WORDS) if (re.test(hay)) return sp;
  return "other";
}

export interface TriageInput {
  description: string;
  fileName?: string;
  answers: Record<string, string>; // question id -> option value
  location?: Location;
  sos?: boolean;
}

export interface TriageResult {
  species: Species;
  urgency: Urgency;
  confidence: number;
  parameters: string[];
  summary: string;
  firstAidScriptId: string;
  serviceType: ServiceType;
  speciesLabel?: string; // overrides SPECIES_LABEL for the case label (set when the AI is unavailable or saw no animal)
}

interface Signal {
  re: RegExp;
  score: number;
  param: string;
}

const SIGNALS: Signal[] = [
  { re: /\b(hit|accident|run over|crash|collision|knocked|takkar|gaadi|gadi)\b|टक्कर|दुर्घटना|ಅಪಘಾತ/, score: 3, param: "Vehicle strike reported" },
  { re: /\b(bleed|bleeding|blood|khoon|khun|raktha)\b|खून|रक्त|ರಕ್ತ/, score: 2, param: "Bleeding reported" },
  { re: /(can'?t|cannot|unable to) (stand|walk|move|get up)|\bparalys|\blying\b/, score: 3, param: "Cannot stand or move" },
  { re: /\b(unconscious|not moving|seizure|seizing|fits?|convuls\w*)\b/, score: 3, param: "Unresponsive or seizing" },
  { re: /\b(poison\w*|foam\w*|froth\w*)\b/, score: 3, param: "Possible poisoning signs" },
  { re: /\b(broken|fracture\w*|bone)\b/, score: 2, param: "Possible broken limb reported" },
  { re: /\b(injur\w*|wound\w*|limp\w*|hurt|sick|weak|thin|maggot\w*|ghayal|zakhmi|chot|bimar|bimaar|gaaya)\b|घायल|ज़ख्मी|चोट|बीमार|ಗಾಯ/, score: 1, param: "Injury or illness reported" },
  { re: /\b(alone|abandon\w*|orphan\w*|crying)\b/, score: 1, param: "Young or alone, reported" },
  { re: /\b(road|highway|traffic|junction|flyover|sadak|raasta|rasta|raste)\b|सड़क|रास्ता|ರಸ್ತೆ/, score: 1, param: "Near traffic" },
];
const CRUELTY = /\b(cruelty|beaten|beating|abuse\w*|tortur\w*|tied up|chained|starv\w*|thrown|stoned|burnt)\b/;
const DEAD = /\b(dead|carcass|died|corpse|mar gaya|mara hua)\b|मर गया|मरा हुआ/;
const NOT_DEAD = /\b(almost|nearly|looks?|seems?|half) dead\b/;
const BITE = /\b(bite|bit|bitten|aggressive|rabid|attack\w*)\b/;
const HEALTHY = /\b(healthy|fine|resting|sleeping|playing|friendly)\b/;
const COLLAR = /\b(collar|harness|tag)\b/;

function pickScript(species: Species, urgency: Urgency, params: string[]): string {
  if (params.some((p) => p.startsWith("Dead animal"))) return "dead_animal";
  if (params.some((p) => p.startsWith("Possible cruelty"))) return "cruelty_evidence";
  if (params.some((p) => p.startsWith("Bite reported") || p === "Biting or aggression risk")) return "bite_wash";
  const calm = urgency === "WATCH" || urgency === "LOW";
  switch (species) {
    case "dog":
      return calm ? "dog_watch" : "dog_injured";
    case "cat":
      if (params.some((p) => p.startsWith("Young"))) return "kitten_alone";
      return calm ? "generic_watch" : "cat_injured";
    case "cow":
      return "cow_down";
    case "bird":
      return "bird_injured";
    case "snake":
      return "snake_sighting";
    default:
      return calm ? "generic_watch" : "generic_injured";
  }
}

export function triage(input: TriageInput): TriageResult {
  const text = input.description.toLowerCase();
  const species = detectSpecies(input.description, input.fileName);
  const params: string[] = [];
  let score = 0;
  let matched = 0;

  for (const sig of SIGNALS) {
    if (sig.re.test(text)) {
      score += sig.score;
      params.push(sig.param);
      matched++;
    }
  }
  if (BITE.test(text)) {
    score += 1;
    params.push("Biting or aggression risk");
    matched++;
  }
  if (CRUELTY.test(text)) {
    score += 2;
    params.push("Possible cruelty reported");
    matched++;
  }
  const dead = DEAD.test(text) && !NOT_DEAD.test(text);
  if (dead) params.push("Dead animal reported");
  const collar = COLLAR.test(text);
  if (collar) params.push("Collar or harness seen (possible pet)");
  const healthy = HEALTHY.test(text);

  let answered = 0;
  for (const q of questionsFor(species)) {
    const opt = q.options.find((o) => o.value === input.answers[q.id]);
    if (!opt) continue;
    answered++;
    score += opt.score;
    if (opt.param) params.push(opt.param);
  }
  if (input.sos) {
    score += 4;
    params.push("SOS pressed");
  }

  // Over-triage on purpose: anything with no clear good news is at least HIGH.
  let urgency: Urgency;
  if (score >= 4) urgency = "CRITICAL";
  else if (score >= 1) urgency = "HIGH";
  else if (collar && healthy) urgency = "LOW";
  else if (healthy) urgency = "WATCH";
  else urgency = species === "other" ? "HIGH" : "WATCH";
  if (score >= 1 && score <= 2 && species === "dog" && healthy) urgency = "WATCH";
  if (dead) urgency = "LOW"; // nothing to rescue; routed to the municipality for collection

  let confidence = 0.45 + 0.1 * Math.min(matched, 3) + 0.05 * answered;
  if (species !== "other") confidence += 0.1;
  if (input.fileName) confidence += 0.05;
  confidence = Math.min(0.95, Math.round(confidence * 100) / 100);

  const note = input.description.trim().slice(0, 120);
  const facts = params.length ? `${params.join(". ")}.` : "No clear injury cues reported.";
  const summary = `${SPECIES_LABEL[species]}. ${facts}${note ? ` Reporter note: "${note}"` : ""}`;

  return {
    species,
    urgency,
    confidence,
    parameters: params,
    summary,
    firstAidScriptId: pickScript(species, urgency, params),
    serviceType: routeService(species, urgency, params),
  };
}
