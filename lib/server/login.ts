import "server-only";
import { cookies } from "next/headers";
import { COOKIE, SESSION_HOURS, signSession, type Role } from "@/lib/roleAuth";
import { clearFails, clientIp, recordFail, retryAfter } from "@/lib/rateLimit";
import type { StoreData } from "@/lib/types";
import { currentState, docsOf } from "./app";

// Shared by the three login routes: rate limit per IP, check the credentials against the server's data,
// then set that role's signed session cookie. The error never says which part was wrong.
export async function login<T extends { id: string; name: string }>(
  request: Request,
  role: Role,
  check: (data: StoreData, body: Record<string, unknown>) => Promise<T | null>,
): Promise<Response> {
  const ip = `${role}:${clientIp(request)}`;
  const wait = retryAfter(ip);
  if (wait > 0) return Response.json({ error: "Too many tries. Wait a few minutes." }, { status: 429, headers: { "Retry-After": String(wait) } });
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  let who: T | null = null;
  try {
    const s = await currentState({ role: "admin" });
    who = await check(docsOf(s.docs).store, body);
  } catch (e) {
    console.error("[login]", String(e).slice(0, 200));
    return Response.json({ error: "Could not log in. Try again." }, { status: 503 });
  }
  if (!who) {
    recordFail(ip);
    return Response.json({ error: "Not right" }, { status: 401 });
  }
  clearFails(ip);
  (await cookies()).set(COOKIE[role], await signSession(role, who.id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * SESSION_HOURS[role],
  });
  return Response.json({ ok: true, id: who.id, name: who.name });
}
