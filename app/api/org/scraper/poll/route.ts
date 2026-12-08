import { isOrgAuthed } from "@/lib/orgGuard";
import { pollFeeds } from "@/lib/scraperServer";

export async function POST() {
  if (!(await isOrgAuthed())) return Response.json({ error: "Not logged in" }, { status: 401 });
  return Response.json(await pollFeeds());
}
