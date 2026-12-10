// Login attempt limit: 5 failed tries per 10 minutes per IP. In memory, so it holds per server instance
// (on Vercel each warm instance keeps its own count). A success clears the count.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const fails = new Map<string, number[]>();

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function recent(key: string, now: number): number[] {
  const list = (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) fails.set(key, list);
  else fails.delete(key);
  return list;
}

// Seconds until another try is allowed, or 0 if one is allowed now.
export function retryAfter(key: string, now = Date.now()): number {
  const list = recent(key, now);
  return list.length < MAX_FAILS ? 0 : Math.ceil((list[0] + WINDOW_MS - now) / 1000);
}

export function recordFail(key: string, now = Date.now()): void {
  fails.set(key, [...recent(key, now), now]);
}

export function clearFails(key: string): void {
  fails.delete(key);
}
