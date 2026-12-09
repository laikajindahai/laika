import { Type } from "@/lib/ai/gemini";
import { callGemini } from "@/lib/ai/gemini";
import { guarded, scrubPii } from "@/lib/ai/guard";
import { AssessIn, AssessOut, CARE_LEVELS, FIRST_AID_CARD_IDS } from "@/lib/ai/schemas";

// POST: photo, description and the citizen's answers in; an advisory assessment out. The app combines
// it with its own rule-based triage and never lets it lower the urgency.
export async function POST(request: Request) {
  return guarded(request, AssessIn, async (input) => {
    const answers = input.answers.map((a) => `Q: ${scrubPii(a.question)}\nA: ${scrubPii(a.answer)}`).join("\n");
    const userText = [
      "Assess this animal report. First identify the animal in the photo if one is visible (species); the photo is the main evidence and the description must not override it. Use species \"unknown\" only when truly no animal is visible. Describe only what is visible or stated; do not diagnose and do not give treatment advice.",
      "urgency: CRITICAL (life-threatening or needs help now), HIGH (needs help within an hour), WATCH (monitor, re-check later), LOW (not urgent). When unsure, choose the higher level.",
      "care_level: the kind of help that suits best. required_capabilities: short phrases such as \"vehicle\", \"vet\", \"capture equipment\".",
      "photo_matches_description: false if the photo shows no animal or something different from the description.",
      "needs_human_review: true when you are unsure or the photo is unclear.",
      "first_aid_card_id: pick ONE existing card id from the list; never write new advice.",
      "",
      "<description>",
      scrubPii(input.description),
      "</description>",
      "<answers>",
      answers || "(none)",
      "</answers>",
    ].join("\n");

    const res = await callGemini({
      userText,
      photo: input.photo,
      out: AssessOut,
      schema: {
        type: Type.OBJECT,
        properties: {
          species: { type: Type.STRING, enum: ["dog", "cat", "cow", "bird", "snake", "other", "unknown"] },
          condition_summary: { type: Type.STRING },
          visible_signs: { type: Type.ARRAY, items: { type: Type.STRING } },
          urgency: { type: Type.STRING, enum: ["CRITICAL", "HIGH", "WATCH", "LOW"] },
          urgency_reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
          care_level: { type: Type.STRING, enum: [...CARE_LEVELS] },
          required_capabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          confidence: { type: Type.NUMBER },
          needs_human_review: { type: Type.BOOLEAN },
          photo_matches_description: { type: Type.BOOLEAN },
          first_aid_card_id: { type: Type.STRING, enum: [...FIRST_AID_CARD_IDS] },
        },
        required: [
          "species",
          "condition_summary",
          "visible_signs",
          "urgency",
          "urgency_reasons",
          "care_level",
          "required_capabilities",
          "confidence",
          "needs_human_review",
          "photo_matches_description",
          "first_aid_card_id",
        ],
      },
    });
    return Response.json(res, { status: 200 });
  });
}
