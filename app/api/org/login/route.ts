import { cookies } from "next/headers";
import { ORG_COOKIE, orgKey, sessionToken } from "@/lib/orgAuth";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { key?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";

  if (key !== orgKey()) {
    return Response.json({ error: "Wrong access key" }, { status: 401 });
  }

  (await cookies()).set(ORG_COOKIE, await sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return Response.json({ ok: true });
}
