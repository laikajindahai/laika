import { Type, callGemini } from "@/lib/ai/gemini";
import { guarded } from "@/lib/ai/guard";
import { RankIn, RankOut } from "@/lib/ai/schemas";

// POST: anonymous candidates (A, B, C with factor numbers) in; ranking weights and short reasons out.
// No names, phones, addresses or coordinates ever reach this route (the input schema is strict).
// Advisory: the caller checks the weights and falls back to preset weights on any problem.
const SYSTEM = [
  "You tune the ranking weights for dispatching an animal rescue case to nearby organizations.",
  "You only see anonymous candidates with factor scores from 0 to 100. Do not guess who they are.",
  "Return integer weights for distance, capability, availability, volunteers, reviews and past, summing to exactly 100.",
  "Rules: each weight 0 to 60 and distance at least 10.",
  "CRITICAL: distance 35 to 55, reviews 0 to 5. HIGH: distance 25 to 40. WATCH or LOW: distance 10 to 25, reviews 15 to 30.",
  "Give capability more weight when the care level is specialised (emergency hospital, wildlife, snake handler).",
  "Give one short, plain reason per candidate (under 20 words). Do not diagnose. Return only the JSON object.",
].join(" ");

export async function POST(request: Request) {
  return guarded(request, RankIn, async (input) => {
    const userText = [
      `urgency: ${input.urgency}`,
      `care_level: ${input.care_level}`,
      `required_capabilities: ${input.capabilities.join(", ") || "none"}`,
      `search_radius_km: ${input.radius_km}`,
      "candidates (factor scores 0-100):",
      ...input.candidates.map((c) => `${c.id}: ${JSON.stringify(c.factors)}`),
    ].join("\n");
    const w = { type: Type.INTEGER };
    const res = await callGemini({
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
    return Response.json(res, { status: 200 });
  });
}
