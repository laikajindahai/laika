import { cookies } from "next/headers";
import { COOKIE, sessionToken } from "@/lib/roleAuth";

// Volunteer accounts live in the browser's localStorage, so the server cannot check the PIN: the
// browser verifies it and the server only issues the cookie. Demo grade, not real authentication.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { volunteer?: { id?: unknown; name?: unknown } } | null;
  const v = body?.volunteer;
  if (typeof v?.id !== "string" || v.id.length === 0 || typeof v.name !== "string") {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  (await cookies()).set(COOKIE.volunteer, await sessionToken("volunteer"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return Response.json({ ok: true });
}
