import { Type } from "@/lib/ai/gemini";
import { callGemini } from "@/lib/ai/gemini";
import { guarded, scrubPii } from "@/lib/ai/guard";
import { QuestionsIn, QuestionsOut } from "@/lib/ai/schemas";

// POST: a photo and a description in, 3 to 5 follow-up questions out. Advisory only.
export async function POST(request: Request) {
  return guarded(request, QuestionsIn, async (input) => {
    const known = (input.known ?? []).map(scrubPii);
    const userText = [
      "First identify the animal in the photo, if one is visible; the photo is the main evidence and the description must not override it. Then write 3 to 5 short follow-up questions for the citizen who found the animal, using the photo and the description below.",
      "Choose questions that depend on what is visible or described:",
      "- Injury: can it walk, is it breathing normally, how much bleeding, is it near traffic.",
      "- Thin, skin problems: how long has it been like this, is it eating, is it alone or with young, is it aggressive.",
      "- Bird or wildlife: can it fly, is there a safe place nearby.",
      "- Snake or cow hazard: how far from people, is it trapped.",
      "Never ask for something the description or the known facts already answer. Use type yes_no, choice (with 2 to 5 options) or text. Give each question a short id and a one-line reason (why).",
      "Also fill observations: your species guess, the visible condition in plain words (use \"appears to\"), and your confidence from 0 to 1.",
      "",
      "<description>",
      scrubPii(input.description),
      "</description>",
      known.length ? `<known_facts>\n${known.join("\n")}\n</known_facts>` : "",
    ].join("\n");

    const res = await callGemini({
      userText,
      photo: input.photo,
      out: QuestionsOut,
      schema: {
        type: Type.OBJECT,
        properties: {
          observations: {
            type: Type.OBJECT,
            properties: {
              species_guess: { type: Type.STRING },
              visible_condition: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
            },
            required: ["species_guess", "visible_condition", "confidence"],
          },
          questions: {
            type: Type.ARRAY,
            minItems: "3",
            maxItems: "5",
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                text: { type: Type.STRING },
                type: { type: Type.STRING, enum: ["yes_no", "choice", "text"] },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                why: { type: Type.STRING },
              },
              required: ["id", "text", "type", "why"],
            },
          },
        },
        required: ["observations", "questions"],
      },
    });
    return Response.json(res, { status: 200 });
  });
}
