import { guarded } from "@/lib/ai/guard";
import { rankWeights } from "@/lib/ai/rankCore";
import { RankIn } from "@/lib/ai/schemas";

// POST: anonymous candidates (A, B, C with factor numbers) in; ranking weights and short reasons out.
// No names, phones, addresses or coordinates ever reach this route (the input schema is strict).
// Advisory: the caller checks the weights and falls back to preset weights on any problem.
export async function POST(request: Request) {
  return guarded(request, RankIn, async (input) => Response.json(await rankWeights(input), { status: 200 }));
}
