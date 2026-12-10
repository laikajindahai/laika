import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RequestInfo } from "@/lib/backend";

// The server side of lib/backend.ts. The app's documents live in Supabase (public.app_state, see
// supabase/migrations/20261210000006_app_state.sql). A request that changes data takes a short lease
// lock, loads every document into memory, runs the same mutation code the app always used (synchronous
// reads and writes against that copy), then saves the changed documents and releases the lease in one
// call. Reads for polling take no lock. Only the service role can reach these tables.

interface Ctx {
  docs: Map<string, string>;
  changed: Set<string>;
  held: boolean;
  holder: string;
  info: RequestInfo;
  bg: (() => Promise<unknown>)[];
}

const als = new AsyncLocalStorage<Ctx>();
const LEASE_MS = 8000;
const ACQUIRE_TRIES = 80;

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Without Supabase settings (a local run with no keys) the documents are kept in this server process,
// behind the same lease rules. They reset when the process restarts.
const mem = { docs: {} as Record<string, unknown>, rev: 0, holder: null as string | null, until: 0 };
type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const memoryRpc: Rpc = async (name, a = {}) => {
  const now = Date.now();
  const free = !mem.holder || mem.until < now;
  if (name === "state_begin") {
    if (!free && mem.holder !== a.p_holder) return { data: { ok: false }, error: null };
    mem.holder = a.p_holder as string;
    mem.until = now + (a.p_ms as number);
    return { data: { ok: true, rev: mem.rev, data: structuredClone(mem.docs) }, error: null };
  }
  if (name === "state_commit") {
    if (mem.holder !== a.p_holder || mem.until < now) return { data: { ok: false }, error: null };
    Object.assign(mem.docs, structuredClone(a.p_changes as Record<string, unknown>));
    mem.rev++;
    mem.holder = null;
    return { data: { ok: true, rev: mem.rev }, error: null };
  }
  if (name === "state_release") {
    if (mem.holder === a.p_holder) mem.holder = null;
    return { data: null, error: null };
  }
  return { data: { rev: mem.rev, data: structuredClone(mem.docs) }, error: null };
};
let warned = false;
const rpc: Rpc = async (name, args) => {
  if (supabaseConfigured()) {
    const { data, error } = await db().rpc(name, args);
    return { data, error };
  }
  if (!warned) {
    warned = true;
    console.warn("[state] Supabase is not configured: keeping data in this server process only");
  }
  return memoryRpc(name, args);
};

function toDocs(data: Record<string, unknown> | null | undefined): Map<string, string> {
  return new Map(Object.entries(data ?? {}).map(([k, v]) => [k, JSON.stringify(v)]));
}

async function acquire(): Promise<{ holder: string; docs: Map<string, string> }> {
  const holder = crypto.randomUUID();
  for (let i = 0; i < ACQUIRE_TRIES; i++) {
    const { data, error } = await rpc("state_begin", { p_holder: holder, p_ms: LEASE_MS });
    if (error) throw new Error(`state_begin: ${error.message}`);
    const r = data as { ok: boolean; data?: Record<string, unknown> };
    if (r.ok) return { holder, docs: toDocs(r.data) };
    await sleep(60 + Math.random() * 90);
  }
  throw new Error("busy");
}

async function commit(ctx: Ctx): Promise<void> {
  const changes: Record<string, unknown> = {};
  for (const k of ctx.changed) changes[k] = JSON.parse(ctx.docs.get(k) as string);
  const { data, error } = await rpc("state_commit", { p_holder: ctx.holder, p_changes: changes });
  ctx.held = false;
  ctx.changed.clear();
  if (error) throw new Error(`state_commit: ${error.message}`);
  if (!(data as { ok: boolean }).ok) throw new Error("lease lost");
}

async function release(ctx: Ctx): Promise<void> {
  if (!ctx.held) return;
  ctx.held = false;
  await rpc("state_release", { p_holder: ctx.holder });
}

// Run `fn` with the lease held and every document loaded. Changes are saved when it returns. Work it
// hands to background() is returned so the route can finish it after the response.
export async function withLock<T>(info: RequestInfo, fn: () => T | Promise<T>): Promise<{ value: T; bg: (() => Promise<unknown>)[] }> {
  const outer = als.getStore();
  if (outer?.held) return { value: await fn(), bg: [] };
  const { holder, docs } = await acquire();
  const ctx: Ctx = { docs, changed: new Set(), held: true, holder, info, bg: outer?.bg ?? [] };
  try {
    const value = await als.run(ctx, fn);
    if (ctx.held) await commit(ctx);
    return { value, bg: ctx.bg };
  } catch (e) {
    await release(ctx).catch(() => {});
    throw e;
  }
}

// Every document, without the lease (polls).
export async function readState(): Promise<{ rev: string; docs: Map<string, string> }> {
  const { data, error } = await rpc("state_read");
  if (error) throw new Error(`state_read: ${error.message}`);
  const r = data as { rev: number | string; data: Record<string, unknown> };
  return { rev: String(r.rev), docs: toDocs(r.data) };
}

// Run read-only code (projections) against a set of documents.
export function withDocs<T>(docs: Map<string, string>, info: RequestInfo, fn: () => T): T {
  return als.run({ docs, changed: new Set(), held: false, holder: "", info, bg: [] }, fn);
}

// Install the server backend used by lib/backend.ts.
type G = typeof globalThis & { __laikaServerBackend?: unknown };
(globalThis as G).__laikaServerBackend = {
  get(key: string): string | null {
    return als.getStore()?.docs.get(key) ?? null;
  },
  set(key: string, raw: string): void {
    const ctx = als.getStore();
    if (!ctx) return; // server render: nothing to write to
    if (!ctx.held) throw new Error(`write to ${key} without the lock`);
    ctx.docs.set(key, raw);
    ctx.changed.add(key);
  },
  info(): RequestInfo {
    return als.getStore()?.info ?? {};
  },
  background(fn: () => Promise<unknown>): void {
    const ctx = als.getStore();
    if (ctx) ctx.bg.push(fn);
    else void fn();
  },
  // Run `fn` holding the lease: inside a request that already holds it, directly; otherwise (work that
  // continues after a commit, like the ranking call) by taking it again.
  async locked<T>(fn: () => T | Promise<T>): Promise<T> {
    const ctx = als.getStore();
    if (ctx?.held) return fn();
    const { value } = await withLock(ctx?.info ?? {}, fn);
    return value;
  },
  // Run slow work (a Gemini call) without holding the lease: commit first, then reload after.
  async outside<T>(fn: () => Promise<T>): Promise<T> {
    const ctx = als.getStore();
    if (!ctx?.held) return fn();
    await commit(ctx);
    try {
      return await fn();
    } finally {
      const { holder, docs } = await acquire();
      ctx.holder = holder;
      ctx.docs = docs;
      ctx.held = true;
    }
  },
};
