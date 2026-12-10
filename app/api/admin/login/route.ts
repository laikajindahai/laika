import { cookies } from "next/headers";
import { COOKIE, isAdminKey, signSession } from "@/lib/roleAuth";
import { clearFails, clientIp, recordFail, retryAfter } from "@/lib/rateLimit";

// The admin key is checked here on the server: the real ADMIN_ACCESS_KEY or the demo key. 5 failed tries
// per 10 minutes per IP, then 429. The error text never says which part was wrong.
export async function POST(request: Request) {
  const ip = `admin:${clientIp(request)}`;
  const wait = retryAfter(ip);
  if (wait > 0) return Response.json({ error: "Too many tries. Wait a few minutes." }, { status: 429, headers: { "Retry-After": String(wait) } });
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  if (typeof body?.key !== "string" || body.key.length > 200 || !(await isAdminKey(body.key))) {
    recordFail(ip);
    return Response.json({ error: "Wrong admin key" }, { status: 401 });
  }
  clearFails(ip);
  (await cookies()).set(COOKIE.admin, await signSession("admin", "admin"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 4,
  });
  return Response.json({ ok: true });
}
