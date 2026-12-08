import { cookies } from "next/headers";
import { COOKIE } from "@/lib/roleAuth";

export async function POST() {
  (await cookies()).delete(COOKIE.volunteer);
  return Response.json({ ok: true });
}
