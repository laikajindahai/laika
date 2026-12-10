// Role sessions for the organization, admin and volunteer areas. Citizens have no login: their device is
// identified by the httpOnly "laika_device" cookie. Server and proxy use this file. Client components
// must never import it, so the keys below are never bundled for the browser.
//
// Each role has its own cookie. The cookie value is signed on the server (HMAC-SHA256) and carries the
// role, the account id (organization or volunteer) and an expiry, so one role's cookie never opens
// another area and the server knows exactly which organization or volunteer is calling.

export type Role = "ngo" | "admin" | "volunteer";

export const COOKIE: Record<Role, string> = {
  ngo: "ngo_session",
  admin: "admin_session",
  volunteer: "volunteer_session",
};

export const DEVICE_COOKIE = "laika_device";

export const SESSION_HOURS: Record<Role, number> = { ngo: 8, admin: 4, volunteer: 12 };

const DEMO_ADMIN_KEY = "admin2026";

export function adminKey(): string {
  return process.env.ADMIN_ACCESS_KEY || DEMO_ADMIN_KEY;
}

// Both keys open the admin console: the real ADMIN_ACCESS_KEY (when set) and the demo key, which is kept
// on purpose so the demo always has a working key. Compared in constant time.
export async function isAdminKey(given: string): Promise<boolean> {
  const keys = [process.env.ADMIN_ACCESS_KEY, DEMO_ADMIN_KEY].filter((k): k is string => Boolean(k));
  let ok = false;
  for (const k of keys) if (await sameSecret(given, k)) ok = true;
  return ok;
}

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

// Hash both sides, then compare every byte, so the time taken does not reveal how much of a key matched.
async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// The signing secret: SESSION_SECRET if set, else derived from the Supabase service-role key (server-only),
// else a fixed development value (local runs without any keys).
function signingSecret(): string {
  return process.env.SESSION_SECRET || (process.env.SUPABASE_SERVICE_ROLE_KEY ? `svc:${process.env.SUPABASE_SERVICE_ROLE_KEY}` : "laika-local-dev-session-secret");
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): string {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  return atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(signingSecret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data))));
}

export interface Session {
  role: Role;
  sub: string; // organization id, volunteer id, or "admin"
  exp: number; // ms since epoch
}

export async function signSession(role: Role, sub: string, hours = SESSION_HOURS[role]): Promise<string> {
  const body = b64url(new TextEncoder().encode(JSON.stringify({ r: role, s: sub, e: Date.now() + hours * 3600_000 })));
  return `${body}.${await hmac(`${role}.${body}`)}`;
}

// The session in a cookie value, if the signature is right, the role matches and it has not expired.
export async function verifySession(role: Role, value: string | undefined): Promise<Session | null> {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const want = await hmac(`${role}.${body}`);
  if (want.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const p = JSON.parse(fromB64url(body)) as { r?: string; s?: string; e?: number };
    if (p.r !== role || typeof p.s !== "string" || typeof p.e !== "number" || p.e < Date.now()) return null;
    return { role, sub: p.s, exp: p.e };
  } catch {
    return null;
  }
}

// For the admin login page (a server component): the demo key is always shown, so the demo always has a
// key. The real ADMIN_ACCESS_KEY is never shown.
export function demoKeyHint(role: "admin"): string | null {
  void role;
  return DEMO_ADMIN_KEY;
}
