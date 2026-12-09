import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Notification } from "@/lib/notifications";
import type { Case, Org, StoreData, VolunteerRec } from "@/lib/types";
import { caseFromRow, caseToRow, offerFromRow, offerToRow, orgFromRow, volunteerFromRow } from "./rows";

// A Draft is an in-memory copy of the store that engine code edits freely. Timeline events and
// notifications go into the sink; mutateStore() then writes the changed cases back, one atomic
// commit_case call per case, guarded by the case's version. A concurrent change makes the commit
// fail with 40001 and the whole step is redone on fresh data, so no update is lost.

export interface SinkEvent {
  caseId: string;
  at: string;
  event: string;
  actor: string;
  internal: boolean;
}
export interface SinkNotification {
  caseId: string;
  audience: Notification["audience"];
  recipient_id?: string;
  type: string;
  title: string;
  body: string;
  call_phone?: string;
  once?: boolean;
}
export interface Sink {
  events: SinkEvent[];
  notifs: SinkNotification[];
}
export type Draft = StoreData & { sink: Sink };

export function logEvent(d: Draft, c: Case, text: string, by: string, internal = false) {
  d.sink.events.push({ caseId: c.id, at: new Date().toISOString(), event: text, actor: by, internal });
}

export type NewNotification = Omit<Notification, "id" | "createdAt" | "read">;

export function notify(d: Draft, n: NewNotification, opts?: { once?: boolean }) {
  d.sink.notifs.push({
    caseId: n.caseId,
    audience: n.audience,
    recipient_id: n.recipientId,
    type: n.type,
    title: n.title,
    body: n.body,
    call_phone: n.callPhone,
    once: opts?.once,
  });
}

// ---------------------------------------------------------------- loading
const PAGE = 1000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function all(table: string, cols = "*", order?: string): Promise<any[]> {
  const sb = supabaseAdmin();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = sb.from(table).select(cols).range(from, from + PAGE - 1);
    if (order) q = q.order(order);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

export interface Loaded {
  data: StoreData;
}

// Every organization, volunteer and case (with its offers). Cases carry no reportIds here.
export async function loadStore(): Promise<StoreData> {
  const [orgRows, volRows, caseRows, offerRows] = await Promise.all([
    all("organizations", "*", "created_at"),
    all("volunteers", "*", "created_at"),
    all("cases", "*", "reported_at"),
    all("offers", "*", "sent_at"),
  ]);
  const orgs: Org[] = orgRows.map(orgFromRow);
  const vols: VolunteerRec[] = volRows.filter((v) => v.status !== "declined").map(volunteerFromRow);
  const volById = new Map(volRows.map((v) => [v.id as string, v]));
  const byCase = new Map<string, ReturnType<typeof offerFromRow>[]>();
  for (const o of offerRows) {
    const list = byCase.get(o.case_id) ?? [];
    list.push(offerFromRow(o));
    byCase.set(o.case_id, list);
  }
  const cases: Case[] = caseRows.map((r) => {
    const v = r.rescuer_id ? volById.get(r.rescuer_id) : undefined;
    const rescuer = v ? { id: v.id, name: v.name, vehicle: vehicleOf(v.vehicle), phone: v.phone } : undefined;
    return caseFromRow(r, byCase.get(r.id) ?? [], rescuer);
  });
  return { animals: [], reports: [], cases, orgs, volunteers: vols };
}

function vehicleOf(v: string): "car" | "two-wheeler" | "pickup" | "none" {
  return v === "bike" ? "two-wheeler" : v === "car" ? "car" : v === "van" ? "pickup" : "none";
}

// ---------------------------------------------------------------- committing
export class ConflictError extends Error {}

function isConflict(e: { code?: string; message?: string } | null): boolean {
  return Boolean(e && (e.code === "40001" || /conflict/i.test(e.message ?? "")));
}

export interface MutateOptions {
  // A step that touches many cases (the cron tick): a conflict skips that case, the next tick retries it.
  tolerateConflicts?: boolean;
  attempts?: number;
}

// Runs `fn` on a fresh Draft and writes back whatever changed. Returns false when `fn` returned false
// or nothing changed. Retries on a version conflict unless tolerateConflicts is set.
export async function mutateStore(fn: (d: Draft) => boolean | void, opts: MutateOptions = {}): Promise<boolean> {
  const attempts = opts.attempts ?? 5;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const data = await loadStore();
    const before = new Map(data.cases.map((c) => [c.id, structuredClone(c)]));
    const d: Draft = { ...data, sink: { events: [], notifs: [] } };
    if (fn(d) === false) return false;
    let conflicted = false;
    let wrote = false;
    for (const c of d.cases) {
      const b = before.get(c.id);
      if (!b) continue;
      const row = caseToRow(c);
      const old = caseToRow(b);
      const patch: Record<string, unknown> = {};
      for (const k of Object.keys(row)) if (JSON.stringify(row[k]) !== JSON.stringify(old[k])) patch[k] = row[k];
      const offers = c.offers
        .filter((o) => {
          const bo = b.offers.find((x) => x.id === o.id);
          return !bo || JSON.stringify(offerToRow(o)) !== JSON.stringify(offerToRow(bo));
        })
        .map(offerToRow);
      const events = d.sink.events.filter((e) => e.caseId === c.id).map(({ at, event, actor, internal }) => ({ at, event, actor, internal }));
      const notifs = d.sink.notifs.filter((n) => n.caseId === c.id).map(({ caseId, ...rest }) => (void caseId, rest));
      if (Object.keys(patch).length === 0 && offers.length === 0 && events.length === 0 && notifs.length === 0) continue;
      const { error } = await supabaseAdmin().rpc("commit_case", {
        p_case: c.id,
        p_expected: b.version ?? 0,
        p_patch: patch,
        p_offers: offers,
        p_events: events,
        p_notifs: notifs,
      });
      if (error) {
        if (isConflict(error)) {
          conflicted = true;
          if (opts.tolerateConflicts) continue;
          break;
        }
        // One active task per volunteer is a database rule: lose the race cleanly.
        if (error.code === "23505") throw new ConflictError("That volunteer is already on a task.");
        throw new Error(`commit_case: ${error.message}`);
      }
      wrote = true;
    }
    if (!conflicted || opts.tolerateConflicts) return wrote;
  }
  throw new ConflictError("The case changed while saving. Please try again.");
}
