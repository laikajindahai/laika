import { isOrgAuthed } from "@/lib/orgGuard";
import { intakeText } from "@/lib/scraperServer";

export async function POST(request: Request) {
  if (!(await isOrgAuthed())) return Response.json({ error: "Not logged in" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { text?: unknown; publishedAt?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return Response.json({ accepted: false, reason: "Paste some text first." }, { status: 400 });
  const at = typeof body?.publishedAt === "string" ? body.publishedAt : undefined;
  return Response.json(intakeText(text, at));
}
