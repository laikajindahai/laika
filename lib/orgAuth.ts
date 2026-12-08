// Org access-key auth (demo grade). The cookie holds a hash derived from the key, never the key.
// Shared by the login route and proxy.ts, so it uses only Web Crypto (works in any runtime).

export const ORG_COOKIE = "org_session";
const DEFAULT_KEY = "rescue2026";

export function orgKey(): string {
  return process.env.ORG_ACCESS_KEY || DEFAULT_KEY;
}

export async function sessionToken(): Promise<string> {
  const data = new TextEncoder().encode(`pawalert-org:${orgKey()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
