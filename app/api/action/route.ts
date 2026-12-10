import { after } from "next/server";
import { registeredAction } from "@/lib/backend";
import { docsOf, withLock } from "@/lib/server/app";
import { guard } from "@/lib/server/guards";
import { getItem } from "@/lib/backend";
import { asArea, infoOf, viewerFor } from "@/lib/server/viewer";

// Runs one named action for the caller, on the server. The caller's role comes from its session cookie
// (or the device cookie for citizens), the guard checks that this role may do this to this record, and
// only then does the action run, under the server lock. The browser never writes shared data directly.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { name?: unknown; args?: unknown; area?: unknown; tokens?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name : "";
  const args = Array.isArray(body?.args) ? body.args : [];
  const fn = registeredAction(name);
  if (!fn) return Response.json({ error: "Unknown action" }, { status: 404 });
  const tokens = Array.isArray(body?.tokens) ? body.tokens.filter((t): t is string => typeof t === "string") : [];
  const v = await viewerFor(asArea(body?.area), tokens);
  try {
    const r = await withLock(infoOf(v), async () => {
      const m = new Map<string, string>();
      for (const k of ["pawalert:v4", "notifications"]) {
        const raw = getItem(k);
        if (raw) m.set(k, raw);
      }
      const docs = docsOf(m);
      const allowed = guard(name, args, { v, data: docs.store, notifications: docs.notifications });
      if (!allowed) return { refused: true as const };
      return { refused: false as const, result: await (fn as (...a: unknown[]) => unknown)(...allowed) };
    });
    if (r.bg.length) after(() => Promise.allSettled(r.bg.map((f) => f())));
    if (r.value.refused) return Response.json({ error: "Not allowed" }, { status: 403 });
    return Response.json({ result: r.value.result ?? null });
  } catch (e) {
    console.error("[api/action]", name, String(e).slice(0, 200));
    return Response.json({ error: "Could not save. Try again." }, { status: 503 });
  }
}
