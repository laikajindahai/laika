// Where the app's documents live. The same app code (store, offers, dispatch, notifications) reads and
// writes named documents through getItem / setItem; this file decides where they go:
//
// - On the server, inside a request, the documents come from Supabase (lib/server/state.ts installs the
//   server backend). Mutations run there, under a lease lock.
// - In the browser, the shared documents are a read-only copy of what the server sent this role
//   (GET /api/state): a citizen only ever receives their own cases. Changes go to the server as named
//   actions (POST /api/action), never as raw writes. Local-only keys (drafts, preferences) use localStorage.
// - In unit tests (no window, no server backend) everything is kept in memory.

export const SERVER_KEYS = new Set(["pawalert:v4", "notifications", "messages", "platformSettings", "listingHidden"]);

export interface RequestInfo {
  deviceId?: string;
  role?: "citizen" | "org" | "volunteer" | "admin";
  sub?: string; // org id or volunteer id
}

interface ServerBackend {
  get(key: string): string | null;
  set(key: string, raw: string): void;
  info(): RequestInfo;
  background(fn: () => Promise<unknown>): void;
  locked<T>(fn: () => T | Promise<T>): Promise<T>;
  outside<T>(fn: () => Promise<T>): Promise<T>;
  rank?(body: unknown): Promise<unknown>;
}

// Who is making this server request (empty in the browser and in tests).
export function requestInfo(): RequestInfo {
  return serverBackend()?.info() ?? {};
}

// Work that continues after this change is saved (for example the ranking call). On the server it runs
// after the request commits, with its own lock; elsewhere it starts now.
export function background(fn: () => Promise<unknown>): void {
  const sb = serverBackend();
  if (sb) sb.background(fn);
  else void fn();
}

// Run `fn` holding the server lock (a no-op wrapper in the browser and in tests).
export function locked<T>(fn: () => T | Promise<T>): Promise<T> {
  const sb = serverBackend();
  return sb ? sb.locked(fn) : Promise.resolve(fn());
}

// Run slow work (a model call) without holding the server lock.
export function outside<T>(fn: () => Promise<T>): Promise<T> {
  const sb = serverBackend();
  return sb ? sb.outside(fn) : fn();
}

// The ranking call made directly on the server (the browser posts to /api/ai/rank instead).
export function serverRank(): ((body: unknown) => Promise<unknown>) | undefined {
  return serverBackend()?.rank;
}

// A random tracking token: 24 random bytes, base64url (32 characters).
export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type G = typeof globalThis & { __laikaServerBackend?: ServerBackend };
const serverBackend = (): ServerBackend | undefined => (globalThis as G).__laikaServerBackend;

const isBrowser = () => typeof window !== "undefined";

// ---- Browser copy of the server documents ----

const cache = new Map<string, string>();
const memory = new Map<string, string>(); // tests, and a browser with storage blocked
const listeners = new Set<() => void>();
let loaded = false;

export function getItem(key: string): string | null {
  const sb = serverBackend();
  if (sb) return sb.get(key);
  if (!isBrowser()) return memory.get(key) ?? null;
  if (SERVER_KEYS.has(key)) return cache.get(key) ?? null;
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function setItem(key: string, raw: string): void {
  const sb = serverBackend();
  if (sb) return sb.set(key, raw);
  if (!isBrowser()) {
    memory.set(key, raw);
    listeners.forEach((l) => l());
    return;
  }
  if (SERVER_KEYS.has(key)) {
    // Only server actions change shared documents. A local write here would be lost at the next refresh.
    cache.set(key, raw);
    listeners.forEach((l) => l());
    return;
  }
  memory.set(key, raw);
  try {
    window.localStorage.setItem(key, raw);
  } catch {
    // storage blocked: the memory copy keeps working
  }
  listeners.forEach((l) => l());
}

export function subscribeBackend(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// True once the browser has its first copy from the server.
export function isLoaded(): boolean {
  return loaded || !isBrowser() || Boolean(serverBackend());
}

// ---- Talking to the server ----

let rev: string | null = null;
let inflight: Promise<void> | null = null;

// The tracking tokens this browser holds (its reports), sent so the server can include those cases.
function myTokens(): string[] {
  try {
    const raw = window.localStorage.getItem("myReports");
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Which area this page belongs to decides which session the server uses for the projection.
export function areaOf(pathname: string): "admin" | "org" | "volunteer" | "citizen" {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/org" || pathname.startsWith("/org/")) return "org";
  if (pathname === "/volunteer" || pathname.startsWith("/volunteer/")) return "volunteer";
  return "citizen";
}

let extraToken: string | null = null;
function allTokens(): string[] {
  const t = myTokens();
  if (extraToken && !t.includes(extraToken)) t.push(extraToken);
  return t;
}
// A tracking link opened on this page (/track/<token>): ask the server for that case too.
export function setExtraToken(t: string | null): Promise<void> {
  if (t === extraToken) return inflight ?? Promise.resolve();
  extraToken = t;
  rev = null;
  return (inflight ?? Promise.resolve()).then(() => refresh(true));
}

export function refresh(force = false): Promise<void> {
  if (!isBrowser()) return Promise.resolve();
  if (inflight) return inflight;
  if (force) rev = null;
  inflight = (async () => {
    try {
      const tokens = allTokens();
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: areaOf(window.location.pathname), tokens, rev }),
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { rev: string; unchanged?: boolean; data?: Record<string, unknown> };
      if (!json.unchanged && json.data) {
        cache.clear();
        for (const [k, v] of Object.entries(json.data)) cache.set(k, JSON.stringify(v));
      }
      rev = json.rev;
      loaded = true;
      listeners.forEach((l) => l());
    } catch {
      // offline: keep the last copy
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// Runs a named action on the server and then reloads this role's copy. The result comes back as the
// action returned it (or { ok: false, error } if the server refused).
export async function rpc<R>(name: string, args: unknown[]): Promise<R> {
  const res = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, args, area: areaOf(window.location.pathname), tokens: allTokens() }),
  });
  const json = (await res.json().catch(() => ({ ok: false, error: "Server error" }))) as { result?: R; ok?: boolean; error?: string };
  await refresh(true);
  if (!res.ok) return { ok: false, error: json.error ?? "Not allowed" } as R;
  return json.result as R;
}

// ---- Actions ----

type AnyFn = (...args: never[]) => unknown;
const registry = new Map<string, AnyFn>();

// Wraps a function that changes shared data. On the server (and in tests) it is the function itself. In
// the browser it sends the call to the server, which checks the caller's role and runs it there. The
// browser version returns a Promise, so callers that use the result await it.
export function action<A extends unknown[], R>(name: string, fn: (...args: A) => R): (...args: A) => Promise<Awaited<R>> {
  registry.set(name, fn as unknown as AnyFn);
  if (isBrowser() && !serverBackend()) return (...args: A) => rpc<Awaited<R>>(name, args);
  return fn as unknown as (...args: A) => Promise<Awaited<R>>;
}

export function registeredAction(name: string): AnyFn | undefined {
  return registry.get(name);
}
