import { callGemini } from "@/lib/ai/gemini";
import { normalizeGate } from "@/lib/ai/gate";
import { normalizeQuestions } from "@/lib/ai/questions";
import { guarded, scrubPii } from "@/lib/ai/guard";
import { PROMPT_VERSION, questionsPrompt } from "@/lib/ai/prompts/intake";
import { QuestionsIn, QuestionsOut } from "@/lib/ai/schemas";

// POST: a photo and a description in, 3 to 5 follow-up questions out. Advisory only.
export async function POST(request: Request) {
  return guarded(request, QuestionsIn, async (input) => {
    const known = (input.known ?? []).map(scrubPii);
    const res = await callGemini({
      userText: questionsPrompt(scrubPii(input.description), known),
      photo: input.photo,
      out: QuestionsOut,
      promptVersion: PROMPT_VERSION.questions,
    });
    if (res.ok) {
      const gated = normalizeGate(res.data, Boolean(input.photo));
      // The question rules (0 to 4, at most 2 when CRITICAL, at most 3 required, nothing the photo shows) are code, not prompt.
      res.data = { ...gated, questions: gated.animal_present === "no" ? [] : normalizeQuestions(gated.questions, gated.urgency_estimate) };
    }
    // Rejections are counted by code, so a model that starts rejecting real animals shows up in the logs.
    if (res.ok && res.data.animal_present !== "yes") console.info(`[ai:gate] route=questions animal_present=${res.data.animal_present} code=${res.data.rejection_code ?? "none"}`);
    return Response.json(res, { status: 200 });
  });
}
