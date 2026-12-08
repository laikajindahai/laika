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

const DEMO_NGO_KEY = "rescue2026";
const DEMO_ADMIN_KEY = "admin2026";

export function ngoKey(): string {
  return process.env.NGO_ACCESS_KEY || process.env.ORG_ACCESS_KEY || DEMO_NGO_KEY;
}

export function adminKey(): string {
  return process.env.ADMIN_ACCESS_KEY || DEMO_ADMIN_KEY;
}

function secretFor(role: Role): string {
  if (role === "ngo") return ngoKey();
  if (role === "admin") return adminKey();
  return process.env.VOLUNTEER_SESSION_SECRET || "volunteer-demo-secret";
}

// Each role hashes its own secret with its own name, so one role's cookie never opens another area.
export async function sessionToken(role: Role): Promise<string> {
  const data = new TextEncoder().encode(`pawalert-${role}:${secretFor(role)}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// For the login pages (server components): show demo credentials only while the key is still the
// built-in demo value. With a real key set in the environment, nothing is shown.
export function demoKeyHint(role: "ngo" | "admin"): string | null {
  if (role === "ngo") return process.env.NGO_ACCESS_KEY || process.env.ORG_ACCESS_KEY ? null : DEMO_NGO_KEY;
  return process.env.ADMIN_ACCESS_KEY ? null : DEMO_ADMIN_KEY;
}
