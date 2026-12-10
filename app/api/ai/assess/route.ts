import { callGemini } from "@/lib/ai/gemini";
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
    return Response.json(res, { status: 200 });
  });
}
