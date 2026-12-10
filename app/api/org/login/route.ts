import { cookies } from "next/headers";
import { COOKIE, sessionToken } from "@/lib/roleAuth";

// A registered organization account. Accounts live in the
// browser's localStorage, so the server cannot check the password; the browser verifies it and the
// server only issues the cookie. Demo grade, not real authentication.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    account?: { id?: unknown; name?: unknown };
  } | null;

  const byAccount =
    typeof body?.account?.id === "string" && body.account.id.length > 0 && typeof body.account.name === "string";
  if (!byAccount) return Response.json({ error: "Not allowed" }, { status: 401 });

  (await cookies()).set(COOKIE.ngo, await sessionToken("ngo"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return Response.json({ ok: true });
}
