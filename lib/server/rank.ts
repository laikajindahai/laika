import "server-only";
import { callGemini } from "@/lib/ai/gemini";
import { PROMPT_VERSION, RANK_SYSTEM, rankPrompt } from "@/lib/ai/prompts/intake";
import { RankIn, RankOut } from "@/lib/ai/schemas";

// The ranking call made directly on the server (the dispatch engine runs here now). Same checks as
// /api/ai/rank: the input is anonymous candidates only, validated by the strict input schema.
type G = typeof globalThis & { __laikaServerBackend?: { rank?: (body: unknown) => Promise<unknown> } };
const sb = (globalThis as G).__laikaServerBackend;
if (sb) {
  sb.rank = async (body: unknown) => {
    const input = RankIn.safeParse(body);
    if (!input.success) return { ok: false, reason: "bad_input" };
    return callGemini({ userText: rankPrompt(input.data), system: RANK_SYSTEM, label: "rank", out: RankOut, promptVersion: PROMPT_VERSION.rank });
  };
}
