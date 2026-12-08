import { isOrgAuthed } from "@/lib/orgGuard";
import { status } from "@/lib/scraperServer";

export async function GET() {
  if (!(await isOrgAuthed())) return Response.json({ error: "Not logged in" }, { status: 401 });
  return Response.json(status());
}
