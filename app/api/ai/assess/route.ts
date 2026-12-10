import { callGemini } from "@/lib/ai/gemini";
import { normalizeGate } from "@/lib/ai/gate";
import { requiredSafety } from "@/lib/ai/safety";
import { guarded, scrubPii } from "@/lib/ai/guard";
import { PROMPT_VERSION, assessPrompt } from "@/lib/ai/prompts/intake";
import { AssessIn, AssessOut } from "@/lib/ai/schemas";

// POST: photo, description and the citizen's answers in; an advisory assessment out. The app combines
// it with its own rule-based triage and never lets it lower the urgency.
export async function POST(request: Request) {
  return guarded(request, AssessIn, async (input) => {
    const answers = input.answers.map((a) => `Q: ${scrubPii(a.question)}\nA: ${scrubPii(a.answer)}`).join("\n");
    const res = await callGemini({
      userText: assessPrompt(scrubPii(input.description), answers),
      photo: input.photo,
      out: AssessOut,
      promptVersion: PROMPT_VERSION.assess,
    });
    if (res.ok) {
      const gated = normalizeGate(res.data, Boolean(input.photo));
      // The model only flags; code forces the flag for a snake or a large animal down.
      res.data = { ...gated, safety_flag: requiredSafety(gated) };
    }
    // Rejections are counted by code, so a model that starts rejecting real animals shows up in the logs.
    if (res.ok && res.data.animal_present !== "yes") console.info(`[ai:gate] route=assess animal_present=${res.data.animal_present} code=${res.data.rejection_code ?? "none"}`);
    return Response.json(res, { status: 200 });
  });
}
