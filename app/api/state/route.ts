import { after } from "next/server";
import { currentState, docsOf } from "@/lib/server/app";
import { project } from "@/lib/server/project";
import { asArea, viewerFor } from "@/lib/server/viewer";

// This role's copy of the shared data. A citizen gets only their own cases (this device's reports and
// the tracking tokens it sends); an organization or volunteer only what is theirs; the admin everything
// except secrets. A staff page without a valid session (login, register) gets public organization names only.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { area?: unknown; tokens?: unknown; rev?: unknown } | null;
  const area = asArea(body?.area);
  const tokens = Array.isArray(body?.tokens) ? body.tokens.filter((t): t is string => typeof t === "string") : [];
  const v = await viewerFor(area, tokens);
  try {
    const s = await currentState(v);
    if (s.bg.length) after(() => Promise.allSettled(s.bg.map((f) => f())));
    const who = v.role === "citizen" ? `c:${v.deviceId}:${[...v.tokens].sort().join(",")}` : v.role === "admin" || v.role === "guest" ? v.role : `${v.role}:${v.sub}`;
    const rev = `${s.rev}|${who}`;
    if (body?.rev === rev) return Response.json({ rev, unchanged: true }, { headers: { "Cache-Control": "no-store" } });
    return Response.json({ rev, data: project(docsOf(s.docs), v) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/state]", String(e).slice(0, 200));
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}
