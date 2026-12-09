import "server-only";
import { z } from "zod";
import { aiConfigured } from "./gemini";

// Shared guards for the AI routes: body cap, input validation, a 30 requests a minute limit per IP (about three calls per report).
// Every failure is reported as { ok: false, reason } with HTTP 200 so the app can fall back silently.

const MAX_BODY = 3 * 1024 * 1024;
const WINDOW_MS = 60_000;
const LIMIT = 30;
const hits = new Map<string, number[]>();

export function rateLimited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  return false;
}

function clientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  return (xff?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "local").trim() || "local";
}

export { scrubPii } from "./scrub";

export type Fail = { ok: false; reason: string };
const fail = (reason: string): Response => Response.json({ ok: false, reason } satisfies Fail, { status: 200 });

export async function guarded<S extends z.ZodType>(
  request: Request,
  schema: S,
  run: (input: z.infer<S>) => Promise<Response>,
): Promise<Response> {
  try {
    if (rateLimited(clientIp(request))) return fail("rate_limited");
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > MAX_BODY) return fail("too_large");
    const raw = await request.text();
    if (raw.length > MAX_BODY) {
      console.error(`[ai] too_large body_chars=${raw.length}`);
      return fail("too_large");
    }
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return fail("invalid_input");
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      // Field names only, never values: the photo or the text is not printed.
      console.error(`[ai] invalid_input body_chars=${raw.length} fields=${parsed.error.issues.map((i) => i.path.join(".")).join(",")}`);
      return fail("invalid_input");
    }
    if (!aiConfigured()) return fail("not_configured");
    return await run(parsed.data);
  } catch {
    return fail("server_error");
  }
}
