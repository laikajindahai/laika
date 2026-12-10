// Role cookies and tokens for the NGO, admin and volunteer areas. Citizens have no login.
// Server and proxy use this file. Client components must never import it, so the keys below
// (and their demo fallbacks) are never bundled for the browser.
//
// NGO and volunteer accounts live in the browser's localStorage, so the server cannot check their
// passwords or PINs: the browser verifies them and the server only issues the cookie. That is demo
// grade, not real authentication. The admin key is checked on the server.

export type Role = "ngo" | "admin" | "volunteer";

export const COOKIE: Record<Role, string> = {
  ngo: "ngo_session",
  admin: "admin_session",
  volunteer: "volunteer_session",
};

const DEMO_ADMIN_KEY = "admin2026";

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

export function adminKey(): string {
  return process.env.ADMIN_ACCESS_KEY || DEMO_ADMIN_KEY;
}

function secretFor(role: Role): string {
  if (role === "ngo") return process.env.ORG_SESSION_SECRET || "organization-demo-secret";
  if (role === "admin") return adminKey();
  return process.env.VOLUNTEER_SESSION_SECRET || "volunteer-demo-secret";
}

// Each role hashes its own secret with its own name, so one role's cookie never opens another area.
export async function sessionToken(role: Role): Promise<string> {
  const data = new TextEncoder().encode(`pawalert-${role}:${secretFor(role)}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// For the admin login page (a server component): the demo key is always shown, so the demo always has a
// key. The real ADMIN_ACCESS_KEY is never shown.
export function demoKeyHint(role: "admin"): string | null {
  void role;
  return DEMO_ADMIN_KEY;
}
