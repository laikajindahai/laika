import "server-only";
import { cookies } from "next/headers";
import { COOKIE, DEVICE_COOKIE, verifySession } from "@/lib/roleAuth";
import type { RequestInfo } from "@/lib/backend";
import type { Viewer } from "./project";

export type Area = "citizen" | "org" | "volunteer" | "admin";

export const asArea = (x: unknown): Area => (x === "org" || x === "volunteer" || x === "admin" ? x : "citizen");

// The device cookie: a random id set by the server on first contact. httpOnly, so page scripts cannot
// read or change it. A client-sent id is never trusted.
export async function deviceId(): Promise<string> {
  const jar = await cookies();
  const have = jar.get(DEVICE_COOKIE)?.value;
  if (have && /^[0-9a-f-]{36}$/.test(have)) return have;
  const id = crypto.randomUUID();
  jar.set(DEVICE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return id;
}

// Who is calling, for the area the page belongs to. Staff areas need that role's signed session cookie;
// with none (or an invalid one) the caller is a guest (public organization names, no cases). Citizens
// need no login.
export async function viewerFor(area: Area, tokens: string[]): Promise<Viewer> {
  const jar = await cookies();
  if (area === "admin") return (await verifySession("admin", jar.get(COOKIE.admin)?.value)) ? { role: "admin" } : { role: "guest" };
  if (area === "org") {
    const s = await verifySession("ngo", jar.get(COOKIE.ngo)?.value);
    return s ? { role: "org", sub: s.sub } : { role: "guest" };
  }
  if (area === "volunteer") {
    const s = await verifySession("volunteer", jar.get(COOKIE.volunteer)?.value);
    return s ? { role: "volunteer", sub: s.sub } : { role: "guest" };
  }
  const cleanTokens = tokens.filter((t) => typeof t === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(t)).slice(0, 50);
  return { role: "citizen", deviceId: await deviceId(), tokens: cleanTokens };
}

export function infoOf(v: Viewer): RequestInfo {
  if (v.role === "citizen") return { role: "citizen", deviceId: v.deviceId };
  if (v.role === "admin") return { role: "admin" };
  if (v.role === "guest") return {};
  return { role: v.role, sub: v.sub };
}
