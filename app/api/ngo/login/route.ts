import { cookies } from "next/headers";
import { COOKIE, ngoKey, sessionToken } from "@/lib/roleAuth";

// Two ways in: the NGO access key (checked here), or a registered NGO account. Accounts live in the
// browser's localStorage, so the server cannot check the password; the browser verifies it and the
// server only issues the cookie. Demo grade, not real authentication.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    key?: unknown;
    account?: { id?: unknown; name?: unknown };
  } | null;

  const byKey = typeof body?.key === "string" && body.key === ngoKey();
  const byAccount =
    typeof body?.account?.id === "string" && body.account.id.length > 0 && typeof body.account.name === "string";
  if (!byKey && !byAccount) return Response.json({ error: "Wrong access key" }, { status: 401 });

  (await cookies()).set(COOKIE.ngo, await sessionToken("ngo"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return Response.json({ ok: true });
}
