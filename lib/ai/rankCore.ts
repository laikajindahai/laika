import "server-only";
import { Type, callGemini } from "./gemini";
import { RankOut, type RankInput } from "./schemas";

// Asks Gemini for ranking weights. Anonymous candidates (A, B, C with factor numbers) in; weights and
// short reasons out. Shared by the /api/ai/rank route and the server-side dispatch engine.
const SYSTEM = [
  "You tune the ranking weights for dispatching an animal rescue case to nearby organizations.",
  "You only see anonymous candidates with factor scores from 0 to 100. Do not guess who they are.",
  "Return integer weights for distance, capability, availability, volunteers, reviews and past, summing to exactly 100.",
  "Rules: each weight 0 to 60 and distance at least 10.",
  "CRITICAL: distance 35 to 55, reviews 0 to 5. HIGH: distance 25 to 40. WATCH or LOW: distance 10 to 25, reviews 15 to 30.",
  "Give capability more weight when the care level is specialised (emergency hospital, wildlife, snake handler).",
  "Give one short, plain reason per candidate (under 20 words). Do not diagnose. Return only the JSON object.",
].join(" ");

export async function rankWeights(input: RankInput) {
  const userText = [
    `urgency: ${input.urgency}`,
    `care_level: ${input.care_level}`,
    `required_capabilities: ${input.capabilities.join(", ") || "none"}`,
    `search_radius_km: ${input.radius_km}`,
    "candidates (factor scores 0-100):",
    ...input.candidates.map((c) => `${c.id}: ${JSON.stringify(c.factors)}`),
  ].join("\n");
  const w = { type: Type.INTEGER };
  return callGemini({
    userText,
    system: SYSTEM,
    label: "rank",
    out: RankOut,
    schema: {
      type: Type.OBJECT,
      properties: {
        weights: {
          type: Type.OBJECT,
          properties: { distance: w, capability: w, availability: w, volunteers: w, reviews: w, past: w },
          required: ["distance", "capability", "availability", "volunteers", "reviews", "past"],
        },
        rationale: { type: Type.STRING },
        reasons: {
          type: Type.ARRAY,
          items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, reason: { type: Type.STRING } }, required: ["id", "reason"] },
        },
      },
      required: ["weights", "rationale", "reasons"],
    },
  });
}
