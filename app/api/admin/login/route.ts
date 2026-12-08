import { cookies } from "next/headers";
import { adminKey, COOKIE, sessionToken } from "@/lib/roleAuth";

// The admin key is read from ADMIN_ACCESS_KEY on the server (with a demo fallback that exists only
// here). It is checked here and never sent to the browser.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  if (typeof body?.key !== "string" || body.key !== adminKey()) {
    return Response.json({ error: "Wrong admin key" }, { status: 401 });
  }
  (await cookies()).set(COOKIE.admin, await sessionToken("admin"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 4,
  });
  return Response.json({ ok: true });
}
