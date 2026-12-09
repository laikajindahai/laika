import "server-only";
import { rankWeights } from "@/lib/ai/rankCore";
import type { RankResult } from "@/lib/ai/schemas";
import {
  FACTOR_KEYS,
  FACTOR_LABEL,
  PRESET_WEIGHTS,
  capabilityFit,
  careLevelOf,
  reviewScore,
  scoreOf,
  validWeights,
} from "@/lib/autoDispatch";
import { distanceKm } from "@/lib/routing";
import type { Settings, Tier } from "@/lib/settings";
import { isFlagged } from "@/lib/verify";
import type { Case, Dispatch, Factors, Offer, Org, RankedOrg, Weights } from "@/lib/types";
import { logEvent, mutateStore, notify, type Draft } from "./draft";
import { getSettings } from "./settings";

// Automatic dispatch, on the server. When a case is created (or released by a person, or its offers
// run out) this builds the eligible set with hard filters, scores each organization on six factors in
// code, lets Gemini suggest the factor weights (anonymous candidates only), ranks by the weighted
// score and releases offers in waves by urgency. Gemini never sees names, phones, addresses or
// coordinates and can never override a hard filter. Everything lives in the case (cases.dispatch and
// the offers rows). Timers use the persisted expires_at / next_wave_at, so any caller (pg_cron, the
// cron route, a request) can advance a case and the result is the same: every step is idempotent.

const CITY = { lat: 12.9716, lng: 77.5946 }; // used when a case has no pin
const STALE_RANK_MS = 8000; // a ranking request older than this is finished with preset weights
const iso = (ms: number) => new Date(ms).toISOString();
const round1 = (n: number) => Math.round(n * 10) / 10;
const rid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

// ---- Hard filters: the reason string is shown to the admin ----

function filterReason(o: Org, c: Case, km: number, radiusKm: number, nowMs: number): string | null {
  if (!o.verified) return "not verified";
  if (o.onDuty === false) return "off duty";
  if (o.species.length > 0 && c.species !== "other" && !o.species.includes(c.species)) return `does not handle ${c.species}`;
  if (capabilityFit(o, careLevelOf(c), c) < 25) return "care level not offered";
  // India Standard Time, so a server in UTC still applies the same opening hours as the clinic's clock.
  const hour = new Date(nowMs + 5.5 * 3_600_000).getUTCHours();
  if (!o.open24x7 && (hour < 8 || hour >= 21)) return "closed now";
  if (o.kennels.total > 0 && o.kennels.used >= o.kennels.total) return "no capacity";
  if (km > radiusKm) return `out of radius (${km} km, limit ${radiusKm} km)`;
  return null;
}

function at(c: Case) {
  return c.lat !== undefined && c.lng !== undefined ? { lat: c.lat, lng: c.lng } : CITY;
}

// ---- Factors (0-100), all computed in code ----

function pastResponse(d: Draft, orgId: string): number {
  let n = 0;
  let pts = 0;
  for (const c of d.cases) {
    for (const o of c.offers) {
      if (o.orgId !== orgId || o.state === "pending" || o.state === "cancelled") continue;
      n++;
      pts += o.state === "accepted" ? 1 : o.state === "rejected" || o.state === "passed" ? 0.5 : 0;
    }
  }
  return n === 0 ? 50 : Math.round((pts / n) * 100);
}

function factorsFor(d: Draft, o: Org, km: number, radiusKm: number, nowMs: number): Factors {
  const hour = new Date(nowMs + 5.5 * 3_600_000).getUTCHours();
  const open = o.open24x7 || (hour >= 8 && hour < 21);
  const base = o.open24x7 ? 100 : open ? 75 : 0;
  const room = o.kennels.total > 0 ? ((o.kennels.total - o.kennels.used) / o.kennels.total) * 100 : 100;
  const onShift = d.volunteers.filter((v) => v.orgId === o.id && v.onShift && v.approval !== "pending").length;
  return {
    distance: Math.round(Math.max(0, Math.min(100, (1 - km / radiusKm) * 100))),
    capability: 0, // filled by the caller (needs the case)
    availability: Math.round(0.6 * base + 0.4 * room),
    volunteers: Math.round((Math.min(onShift, 3) / 3) * 100),
    reviews: reviewScore(o.rating),
    past: pastResponse(d, o.id),
  };
}

function sortAndNumber(list: RankedOrg[]): RankedOrg[] {
  list.sort((a, b) => b.score - a.score || a.km - b.km);
  list.forEach((r, i) => (r.rank = i + 1));
  return list;
}

// ---- Rounds ----

function summarize(reasons: string[]): string {
  const counts = new Map<string, number>();
  for (const r of reasons) {
    const key = r.replace(/ \(.*\)$/, "");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([k, n]) => `${k} (${n})`).join(", ") || "no organizations registered";
}

function notifyAdmin(d: Draft, c: Case, title: string, body: string, type: "unaccepted") {
  notify(d, { audience: "admin", caseId: c.id, type, title, body }, { once: true });
}

// Finds eligible organizations at `radius`, widening through the configured steps. Sets c.dispatch to
// a "ranking" round and returns its token, or ends the case as unaccepted and returns null.
export function startRound(d: Draft, c: Case, radius: number, nowMs: number, s: Settings, exclude: Set<string>): string | null {
  const prev = c.dispatch;
  const filtered = prev?.filtered ?? [];
  const care = careLevelOf(c);
  const from = at(c);
  let r = radius;
  for (;;) {
    const found: { org: Org; km: number }[] = [];
    const reasons: string[] = [];
    for (const org of d.orgs) {
      if (exclude.has(org.id)) continue;
      const km = round1(distanceKm(from.lat, from.lng, org.lat, org.lng));
      const why = filterReason(org, c, km, r, nowMs);
      if (why) {
        reasons.push(why);
        filtered.push({ orgId: org.id, reason: why, radiusKm: r });
      } else found.push({ org, km });
    }
    if (found.length > 0) {
      const weights = PRESET_WEIGHTS[c.urgency];
      const ranked = sortAndNumber(
        found.map(({ org, km }) => {
          const f = { ...factorsFor(d, org, km, r, nowMs), capability: capabilityFit(org, care, c) };
          return { orgId: org.id, rank: 0, score: scoreOf(f, weights), factors: f, km } satisfies RankedOrg;
        }),
      );
      const token = `rk-${nowMs.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`;
      c.offerRadiusKm = r;
      c.status = "offered";
      c.dispatch = {
        phase: "ranking",
        radiusKm: r,
        rankToken: token,
        rankStartedAt: iso(nowMs),
        weights,
        weightsSource: "default",
        ranked,
        wave: 0,
        round: (prev?.round ?? 0) + 1,
        filtered: filtered.slice(-60),
        paused: prev?.paused,
        overridden: prev?.overridden,
      };
      if (!prev) logEvent(d, c, c.ai ? `AI assessed: ${c.ai.species}, ${c.ai.urgency}, confidence ${Math.round(c.ai.confidence * 100)}%` : c.aiUnavailable ? "AI unavailable: rule-based triage used" : "Rule-based triage used", "AI", true);
      return token;
    }
    logEvent(d, c, `No eligible organization within ${r} km: ${summarize(reasons)}`, "AI", true);
    const next = s.radiusSteps.find((x) => x > r);
    if (next === undefined) {
      const reason = summarize(reasons);
      c.status = "unaccepted";
      c.offerRadiusKm = r;
      c.dispatch = {
        phase: "exhausted",
        radiusKm: r,
        rankToken: prev?.rankToken ?? "",
        rankStartedAt: iso(nowMs),
        ranked: prev?.ranked ?? [],
        wave: prev?.wave ?? 0,
        round: prev?.round ?? 1,
        filtered: filtered.slice(-60),
        exhaustedReason: reason,
        paused: prev?.paused,
      };
      logEvent(d, c, `No eligible organization: ${reason}`, "AI", true);
      notifyAdmin(d, c, `No eligible organization: ${c.label}`, `${c.landmark}. ${reason}. See Nearby hospitals to contact someone by phone.`, "unaccepted");
      return null;
    }
    logEvent(d, c, `Radius widened to ${next} km`, "AI", true);
    r = next;
  }
}

function endExhausted(d: Draft, c: Case, nowMs: number) {
  const dp = c.dispatch;
  c.status = "unaccepted";
  if (dp) {
    dp.phase = "exhausted";
    dp.exhaustedReason = "No organization accepted";
  }
  c.updatedAt = iso(nowMs);
  logEvent(d, c, `No organization accepted within ${dp?.radiusKm ?? 0} km: moved to the admin Unaccepted list`, "AI", true);
  notifyAdmin(d, c, `Unaccepted: ${c.label}`, `${c.landmark}. No organization accepted it within ${dp?.radiusKm ?? 0} km. Resume dispatch or send it to an organization by hand.`, "unaccepted");
}

// ---- Offers ----

export function windowMin(c: Case, s: Settings): number {
  return c.urgency === "CRITICAL" ? s.criticalTimeoutMin : s.timeoutMin;
}

function sendOffer(d: Draft, c: Case, r: RankedOrg, wave: number, nowMs: number, s: Settings) {
  const org = d.orgs.find((o) => o.id === r.orgId);
  if (!org) return;
  const minutes = windowMin(c, s);
  const offer: Offer = {
    id: rid("of-"),
    orgId: org.id,
    offeredAt: iso(nowMs),
    expiresAt: iso(nowMs + minutes * 60_000),
    state: "pending",
    radiusKm: c.dispatch?.radiusKm ?? 0,
    distanceKm: r.km,
    rank: r.rank,
    score: r.score,
    why: r.why,
    wave,
  };
  c.offers.push(offer);
  r.sentWave = wave;
  notify(d, {
    audience: "ngo",
    recipientId: org.id,
    caseId: c.id,
    type: "offer_received",
    title: `New ${c.urgency} case near you`,
    body: `${c.label}, ${c.landmark}. ${r.km} km away, ranked ${r.rank}. ${c.urgency === "CRITICAL" ? "The first organization to accept gets it. " : ""}Answer within ${minutes} minutes.`,
  });
  logEvent(d, c, `Offer sent to ${org.name} (rank ${r.rank})`, "AI", true);
}

function waveSize(tier: Tier, wave: number, left: number): number {
  const n = wave === 0 ? tier.first : wave === 1 ? tier.second : tier.thereafter === "one" ? 1 : 0;
  return n <= 0 ? left : Math.min(n, left);
}

// Sends the next wave when it is due, or at once when nothing is pending. Returns true if it sent.
function sendWaves(d: Draft, c: Case, nowMs: number, s: Settings): boolean {
  const dp = c.dispatch;
  if (!dp || dp.phase !== "active" || dp.paused) return false;
  let sent = false;
  for (let guard = 0; guard < 40; guard++) {
    const unsent = dp.ranked.filter((r) => r.sentWave === undefined);
    if (unsent.length === 0) break;
    const pending = c.offers.some((o) => o.state === "pending");
    const due = dp.wave === 0 || !pending || (dp.nextWaveAt !== undefined && Date.parse(dp.nextWaveAt) <= nowMs);
    if (!due) break;
    const tier = s.tiers[c.urgency];
    const n = waveSize(tier, dp.wave, unsent.length);
    for (const r of unsent.slice(0, n)) sendOffer(d, c, r, dp.wave, nowMs, s);
    dp.wave++;
    sent = true;
    const left = unsent.length - n;
    dp.nextWaveAt = left > 0 ? iso(nowMs + tier.delayMin * 60_000) : undefined;
    // Waves with no delay go out together; otherwise one wave per pass.
    if (!(left > 0 && tier.delayMin === 0)) break;
  }
  return sent;
}

// ---- Ranking result ----

const labelOf = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);

function applyRank(d: Draft, c: Case, token: string, result: RankResult | null, nowMs: number, s: Settings): boolean {
  const dp = c.dispatch;
  if (!dp || dp.rankToken !== token || dp.phase !== "ranking") return false; // already applied or superseded
  const w = result ? ({ ...result.weights } as Weights) : null;
  const ok = w !== null && validWeights(w);
  const weights = ok ? w : PRESET_WEIGHTS[c.urgency];
  dp.weights = weights;
  dp.weightsSource = ok ? "ai" : "default";
  dp.rationale = ok ? result!.rationale : undefined;
  const reasons = new Map<string, string>();
  if (ok) result!.reasons.forEach((r) => reasons.set(r.id, r.reason));
  // The labels A, B, C were handed out in the order of the provisional ranking.
  const labels = dp.ranked.map((_, i) => labelOf(i));
  dp.ranked.forEach((r, i) => {
    r.score = scoreOf(r.factors, weights);
    r.why = reasons.get(labels[i]);
  });
  sortAndNumber(dp.ranked);
  dp.phase = "active";
  logEvent(d, c, ok ? `AI set ranking weights: ${FACTOR_KEYS.map((k) => `${FACTOR_LABEL[k].toLowerCase()} ${weights[k]}`).join(", ")}` : "Default weights used", "AI", true);
  sendWaves(d, c, nowMs, s);
  c.updatedAt = iso(nowMs);
  return true;
}

// The request carries labels and factor numbers only. The list is anonymous.
async function fetchWeights(c: Case, dp: Dispatch, s: Settings): Promise<RankResult | null> {
  if (s.useAi === false) return null;
  try {
    const res = await Promise.race([
      rankWeights({
        urgency: c.urgency,
        care_level: careLevelOf(c),
        capabilities: c.ai?.required_capabilities ?? [],
        radius_km: dp.radiusKm,
        candidates: dp.ranked.map((r, i) => ({ id: labelOf(i), factors: r.factors })),
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 7000)),
    ]);
    return res && res.ok ? res.data : null;
  } catch {
    return null;
  }
}

// Runs the ranking request for a round and applies the first result. Safe to call twice: applyRank
// ignores a token that was already applied.
export async function runRank(caseId: string, token: string): Promise<void> {
  const s = await getSettings();
  let snap: { c: Case; dp: Dispatch } | null = null;
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (c?.dispatch && c.dispatch.rankToken === token && c.dispatch.phase === "ranking") snap = { c: structuredClone(c), dp: structuredClone(c.dispatch) };
    return false;
  });
  const sn = snap as { c: Case; dp: Dispatch } | null;
  if (!sn) return;
  const result = await fetchWeights(sn.c, sn.dp, s);
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    return applyRank(d, c, token, result, Date.now(), s);
  });
}

// ---- Advancing a case ----

// One step for one case. Returns the token of a ranking round this call started (the caller then runs
// the AI request), or undefined. Idempotent: it only acts on what the stored state says is due.
export function advanceCase(d: Draft, c: Case, nowMs: number, s: Settings): { changed: boolean; token?: string } {
  let changed = false;
  let token: string | undefined;

  if (c.status === "verified" && !c.possibleDuplicateOf && !isFlagged(c) && !c.dispatch) {
    token = startRound(d, c, s.radiusSteps[0], nowMs, s, new Set()) ?? undefined;
    changed = true;
  }
  if (c.status !== "offered" || !c.dispatch) {
    if (changed) c.updatedAt = iso(nowMs);
    return { changed, token };
  }
  const dp = c.dispatch;

  for (const o of c.offers) {
    if (o.state === "pending" && Date.parse(o.expiresAt) <= nowMs) {
      o.state = "timeout";
      o.decidedAt = iso(nowMs);
      const org = d.orgs.find((x) => x.id === o.orgId);
      logEvent(d, c, `Offer timed out: ${org?.name ?? "an organization"}`, "AI", true);
      notify(d, {
        audience: "ngo",
        recipientId: o.orgId,
        caseId: c.id,
        type: "offer_expired",
        title: "Offer expired",
        body: `You did not answer in time for the ${c.label} at ${c.landmark}. It moved on to another organization.`,
      });
      changed = true;
    }
  }

  if (dp.phase === "ranking" && nowMs - Date.parse(dp.rankStartedAt) > STALE_RANK_MS) {
    changed = applyRank(d, c, dp.rankToken, null, nowMs, s) || changed;
  }
  if (dp.phase === "active" && !dp.paused) {
    changed = sendWaves(d, c, nowMs, s) || changed;
    const pending = c.offers.some((o) => o.state === "pending");
    const unsent = dp.ranked.some((r) => r.sentWave === undefined);
    if (!pending && !unsent) {
      // Everyone in this round was asked and nobody accepted: widen.
      const next = s.radiusSteps.find((x) => x > dp.radiusKm);
      if (next === undefined) endExhausted(d, c, nowMs);
      else {
        logEvent(d, c, `Radius widened to ${next} km`, "AI", true);
        const exclude = new Set(c.offers.map((o) => o.orgId));
        token = startRound(d, c, next, nowMs, s, exclude) ?? undefined;
      }
      changed = true;
    }
  }
  if (changed) c.updatedAt = iso(nowMs);
  return { changed, token };
}

// The cron tick: advance every case that is waiting on dispatch, then raise the overdue alerts.
export async function tickDispatch(): Promise<{ started: number; advanced: number }> {
  const s = await getSettings();
  const started: { caseId: string; token: string }[] = [];
  let advanced = 0;
  await mutateStore(
    (d) => {
      const nowMs = Date.now();
      let any = false;
      for (const c of d.cases) {
        if (c.status !== "verified" && c.status !== "offered") {
          overdueAlert(d, c, nowMs);
          continue;
        }
        const r = advanceCase(d, c, nowMs, s);
        if (r.token) started.push({ caseId: c.id, token: r.token });
        if (r.changed) advanced++;
        overdueAlert(d, c, nowMs);
        any = r.changed || any;
      }
      return any || d.sink.notifs.length > 0;
    },
    { tolerateConflicts: true },
  );
  for (const x of started) await runRank(x.caseId, x.token);
  return { started: started.length, advanced };
}

// An admin alert when a CRITICAL case has waited more than 2 minutes with nobody accepting. Once per case.
function overdueAlert(d: Draft, c: Case, nowMs: number) {
  const open = c.status === "verified" || c.status === "offered" || c.status === "unaccepted" || c.status === "submitted" || c.status === "under_review";
  if (!open || isFlagged(c)) return;
  if (c.urgency === "CRITICAL" && nowMs - Date.parse(c.createdAt) > 2 * 60_000) {
    notify(d, { audience: "admin", caseId: c.id, type: "critical_waiting", title: `CRITICAL case waiting: ${c.label}`, body: `${c.landmark}. No organization has accepted it after more than 2 minutes.` }, { once: true });
  }
}

// Starts dispatch for one case. Idempotent: a case that already has a dispatch is not started again.
export async function dispatchCase(caseId: string): Promise<void> {
  const s = await getSettings();
  let token: string | undefined;
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    const r = advanceCase(d, c, Date.now(), s);
    token = r.token;
    return r.changed;
  });
  if (token) await runRank(caseId, token);
}

// ---- Admin overrides (all logged as "Admin overrode dispatch") ----

export type Res = { ok: true } | { ok: false; error: string };
const fail = (error: string): Res => ({ ok: false, error });

function overrideLog(d: Draft, c: Case, what: string, by: string) {
  if (c.dispatch) c.dispatch.overridden = true;
  logEvent(d, c, `Admin overrode dispatch: ${what}`, by, true);
}

export async function pauseDispatch(caseId: string, by = "Admin"): Promise<Res> {
  let out: Res = fail("Case not found.");
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c?.dispatch) return false;
    c.dispatch.paused = true;
    overrideLog(d, c, "paused", by);
    out = { ok: true };
  });
  return out;
}

// Resume: un-pauses, and restarts an exhausted case from the first radius (people may have registered since).
export async function resumeDispatch(caseId: string, by = "Admin"): Promise<Res> {
  const s = await getSettings();
  let token: string | undefined;
  let out: Res = fail("Case not found.");
  await mutateStore((d) => {
    token = undefined;
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    const pendingOrgs = new Set(c.offers.filter((o) => o.state === "pending").map((o) => o.orgId));
    if (c.dispatch) c.dispatch.paused = false;
    if (c.status === "unaccepted" || (c.dispatch && c.dispatch.phase === "exhausted")) {
      token = startRound(d, c, s.radiusSteps[0], Date.now(), s, pendingOrgs) ?? undefined;
    } else if (!c.dispatch && (c.status === "verified" || c.status === "offered")) {
      token = startRound(d, c, s.radiusSteps[0], Date.now(), s, pendingOrgs) ?? undefined;
    }
    overrideLog(d, c, "resumed", by);
    out = { ok: true };
  });
  if (token) await runRank(caseId, token);
  return out;
}

// Move a queued (not yet sent) organization up or down the ranking.
export async function moveQueued(caseId: string, orgId: string, dir: -1 | 1, by = "Admin"): Promise<Res> {
  let out: Res = fail("That organization is not queued.");
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const dp = c?.dispatch;
    if (!c || !dp) return false;
    const i = dp.ranked.findIndex((r) => r.orgId === orgId && r.sentWave === undefined);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= dp.ranked.length || dp.ranked[j].sentWave !== undefined) return false;
    [dp.ranked[i], dp.ranked[j]] = [dp.ranked[j], dp.ranked[i]];
    dp.ranked.forEach((r, k) => (r.rank = k + 1));
    const name = d.orgs.find((o) => o.id === orgId)?.name ?? "an organization";
    overrideLog(d, c, `moved ${name} to rank ${j + 1}`, by);
    out = { ok: true };
  });
  return out;
}

// Send the case to a chosen organization now, even outside the radius or the filters.
export async function sendToOrg(caseId: string, orgId: string, by = "Admin"): Promise<Res> {
  const s = await getSettings();
  let out: Res = fail("Case not found.");
  await mutateStore((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    if (!c || !org || !org.verified) {
      out = fail("Pick a verified organization.");
      return false;
    }
    if (c.status !== "unaccepted" && c.status !== "offered" && c.status !== "verified") {
      out = fail("This case already has an organization.");
      return false;
    }
    if (c.offers.some((o) => o.orgId === orgId && o.state === "pending")) {
      out = fail("That organization already has this offer.");
      return false;
    }
    const nowMs = Date.now();
    const from = at(c);
    const km = round1(distanceKm(from.lat, from.lng, org.lat, org.lng));
    const queued = c.dispatch?.ranked.find((r) => r.orgId === orgId);
    const minutes = windowMin(c, s) * 2;
    c.offers.push({
      id: rid("of-"),
      orgId,
      offeredAt: iso(nowMs),
      expiresAt: iso(nowMs + minutes * 60_000),
      state: "pending",
      radiusKm: c.dispatch?.radiusKm ?? s.radiusSteps[0],
      distanceKm: km,
      manual: true,
      rank: queued?.rank,
      score: queued?.score,
    });
    if (queued) queued.sentWave = queued.sentWave ?? (c.dispatch?.wave ?? 0);
    c.status = "offered";
    c.updatedAt = iso(nowMs);
    notify(d, {
      audience: "ngo",
      recipientId: orgId,
      caseId,
      type: "offer_received",
      title: `New ${c.urgency} case near you`,
      body: `${c.label}, ${c.landmark}. ${km} km away. Answer within ${minutes} minutes.`,
    });
    overrideLog(d, c, `sent to ${org.name}`, by);
    out = { ok: true };
  });
  return out;
}

// Widen the radius by hand and re-rank.
export async function widenAndRerank(caseId: string, by = "Admin"): Promise<Res> {
  const s = await getSettings();
  let token: string | undefined;
  let out: Res = fail("Case not found.");
  await mutateStore((d) => {
    token = undefined;
    const c = d.cases.find((x) => x.id === caseId);
    if (!c || (c.status !== "unaccepted" && c.status !== "offered")) return false;
    const widest = Math.max(c.dispatch?.radiusKm ?? 0, ...s.radiusSteps);
    const next = s.radiusSteps.find((x) => x > (c.dispatch?.radiusKm ?? 0)) ?? widest * 2;
    const exclude = new Set(c.offers.map((o) => o.orgId));
    logEvent(d, c, `Radius widened to ${next} km`, "AI", true);
    token = startRound(d, c, next, Date.now(), { ...s, radiusSteps: [...s.radiusSteps, next] }, exclude) ?? undefined;
    overrideLog(d, c, `widened to ${next} km`, by);
    out = { ok: true };
  });
  if (token) await runRank(caseId, token);
  return out;
}

export { windowMin as offerWindowMin };
