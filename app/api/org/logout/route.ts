import { cookies } from "next/headers";
import { ORG_COOKIE } from "@/lib/orgAuth";

export async function POST() {
  (await cookies()).delete(ORG_COOKIE);
  return Response.json({ ok: true });
}
