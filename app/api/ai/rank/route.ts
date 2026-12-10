import { callGemini } from "@/lib/ai/gemini";
import { guarded } from "@/lib/ai/guard";
import { PROMPT_VERSION, RANK_SYSTEM, rankPrompt } from "@/lib/ai/prompts/intake";
import { RankIn, RankOut } from "@/lib/ai/schemas";

// POST: anonymous candidates (A, B, C with factor numbers) in; ranking weights and short reasons out.
// No names, phones, addresses or coordinates ever reach this route (the input schema is strict).
// Advisory: the caller checks the weights and falls back to preset weights on any problem.
export async function POST(request: Request) {
  return guarded(request, RankIn, async (input) => {
    const res = await callGemini({
      userText: rankPrompt(input),
      system: RANK_SYSTEM,
      label: "rank",
      out: RankOut,
      promptVersion: PROMPT_VERSION.rank,
    });
    return Response.json(res, { status: 200 });
  });
}
