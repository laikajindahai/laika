import { addNotification } from "./notifications";
import { action, background, locked, outside, serverRank } from "./backend";
import { distanceKm } from "./routing";
import { aiEnabledFlag } from "./dispatchFlags";
import { getSettings, type Settings, type Tier } from "./settings";
import { logEvent, mutate } from "./store";
import { isFlagged } from "./verify";
import { DISTANCE_WEIGHT_MIN, WEIGHT_MAX, type RankResult } from "./ai/schemas";
import { coverage, servicesToCapabilities } from "./capabilities";
import { PROFILES, PROFILE_LABEL, defaultProfile, needsExpertise, pickProfile } from "./dispatchConfig";
import { readListings } from "./hospitals";
import type { Case, Dispatch, Factors, FactorKey, Offer, Org, RankedOrg, StoreData, Weights } from "./types";

// Automatic dispatch. When a case is created (or released by a person, or its offers run out) this
// builds the eligible set with hard filters, scores each organization on six factors in code, lets
// Gemini suggest the factor weights (anonymous candidates only), ranks by the weighted score and
// releases offers in waves by urgency. Gemini never sees names, phones, addresses or coordinates and
// can never override a hard filter. Everything lives in the case (Case.dispatch, Offer timestamps), and
// the 2-second tick advances it, so no particular page has to be open.

const CITY = { lat: 12.9716, lng: 77.5946 }; // used when a case has no pin
const RANK_TIMEOUT_MS = 6000;
const STALE_RANK_MS = 8000; // a ranking request older than this is finished with preset weights
const iso = (ms: number) => new Date(ms).toISOString();
const round1 = (n: number) => Math.round(n * 10) / 10;

export const FACTOR_LABEL: Record<FactorKey, string> = {
  distance: "Distance",
  capability: "Capability fit",
  availability: "Availability",
  volunteers: "Volunteers",
  reviews: "Reviews",
  past: "Past response",
};
export const FACTOR_KEYS: FactorKey[] = ["distance", "capability", "availability", "volunteers", "reviews", "past"];

// The weights live in lib/dispatchConfig.ts (named profiles). Gemini may suggest a profile name, never numbers.

// ---- Care level and capability ----

export type CareLevelId = "first_aid_and_shelter" | "veterinary_clinic" | "emergency_hospital" | "wildlife_specialist" | "snake_handler" | "other";

export function careLevelOf(c: Case): CareLevelId {
  if (c.ai?.care_level) return c.ai.care_level;
  if (c.species === "snake") return "snake_handler";
  if (c.urgency === "CRITICAL") return "emergency_hospital";
  if (c.urgency === "HIGH") return "veterinary_clinic";
  return "first_aid_and_shelter";
}

// What the directory listing an organization claimed says it can do, or null when nothing is known.
function knownCapabilities(o: Org): string[] | null {
  if (!o.listingId) return null;
  const l = readListings().find((x) => x.id === o.listingId);
  return l ? servicesToCapabilities(l.services) : null;
}

// Care-level fit, blended with specialist coverage when the case needs a specialist. Unknown coverage is
// neutral (40), never zero: most listings do not name their specialties.
export function capabilityFit(o: Org, care: CareLevelId, c: Case): number {
  const base = careFit(o, care, c);
  const required = c.ai?.required_capabilities;
  if (!needsExpertise(required)) return base;
  return Math.round(0.4 * base + 0.6 * coverage(required, knownCapabilities(o)).score * 100);
}

// How well one kind of organization suits one care level, 0-100.
function careFit(o: Org, care: CareLevelId, c: Case): number {
  const emergency = o.type === "hospital" ? 100 : o.emergency ? 75 : 45;
  switch (care) {
    case "emergency_hospital":
      return o.type === "ngo" ? 30 : emergency;
    case "veterinary_clinic":
      return o.type === "veterinarian" ? 100 : o.type === "hospital" ? 90 : 40;
    case "first_aid_and_shelter":
      return o.type === "ngo" ? 100 : o.type === "veterinarian" ? 60 : 55;
    case "wildlife_specialist":
      return o.type === "ngo" ? (o.species.includes(c.species) ? 90 : 70) : o.type === "hospital" ? 60 : 40;
    case "snake_handler":
      return o.type === "ngo" && o.species.includes("snake") ? 95 : o.type === "ngo" ? 60 : 20;
    default:
      return 60;
  }
}

// ---- Hard filters: the reason string is shown to the admin ----

export function filterReason(o: Org, c: Case, km: number, radiusKm: number, nowMs: number): string | null {
  if (!o.verified) return "not verified";
  if (o.onDuty === false) return "off duty";
  if (o.species.length > 0 && c.species !== "other" && !o.species.includes(c.species)) return `does not handle ${c.species}`;
  // Eligibility uses the care level only. Specialist coverage changes the score, never who is eligible.
  if (careFit(o, careLevelOf(c), c) < 25) return "care level not offered";
  const hour = new Date(nowMs).getHours();
  if (!o.open24x7 && (hour < 8 || hour >= 21)) return "closed now";
  if (o.kennels.total > 0 && o.kennels.used >= o.kennels.total) return "no capacity";
  if (km > radiusKm) return `out of radius (${km} km, limit ${radiusKm} km)`;
  return null;
}

function at(c: Case) {
  return c.lat !== undefined && c.lng !== undefined ? { lat: c.lat, lng: c.lng } : CITY;
}

// ---- Factors (0-100), all computed in code ----

function pastResponse(d: StoreData, orgId: string): number {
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

// Bayesian mean with a prior of 20 reviews at 4.0, mapped from 1-5 to 0-100. No reviews = 50.
export function reviewScore(rating: Org["rating"]): number {
  if (!rating || rating.count <= 0) return 50;
  const bayes = (20 * 4.0 + rating.count * rating.mean) / (20 + rating.count);
  return Math.round(Math.max(0, Math.min(100, ((bayes - 1) / 4) * 100)));
}

// 0-100: 100 at the case, 0 at the edge of the search radius. Always scored against the radius of THAT pass.
export function distanceFactor(km: number, radiusKm: number): number {
  return Math.round(Math.max(0, Math.min(100, (1 - km / radiusKm) * 100)));
}

function factorsFor(d: StoreData, o: Org, km: number, radiusKm: number, nowMs: number): Factors {
  const hour = new Date(nowMs).getHours();
  const open = o.open24x7 || (hour >= 8 && hour < 21);
  const base = o.open24x7 ? 100 : open ? 75 : 0;
  const room = o.kennels.total > 0 ? ((o.kennels.total - o.kennels.used) / o.kennels.total) * 100 : 100;
  const onShift = d.volunteers.filter((v) => v.orgId === o.id && v.onShift && v.approval !== "pending").length;
  return {
    distance: distanceFactor(km, radiusKm),
    capability: 0, // filled by the caller (needs the case)
    availability: Math.round(0.6 * base + 0.4 * room),
    volunteers: Math.round((Math.min(onShift, 3) / 3) * 100),
    reviews: reviewScore(o.rating),
    past: pastResponse(d, o.id),
  };
}

export function scoreOf(f: Factors, w: Weights): number {
  return round1(FACTOR_KEYS.reduce((s, k) => s + w[k] * f[k], 0) / 100);
}

// Valid when every weight is an integer 0-60, distance is at least 10 and the sum is 100.
export function validWeights(w: Weights): boolean {
  const vals = FACTOR_KEYS.map((k) => w[k]);
  return vals.every((v) => Number.isInteger(v) && v >= 0 && v <= WEIGHT_MAX) && w.distance >= DISTANCE_WEIGHT_MIN && vals.reduce((a, b) => a + b, 0) === 100;
}

export function sortAndNumber(list: RankedOrg[]): RankedOrg[] {
  // Score, then nearer, then id: the same input always gives the same order, whatever order it arrives in.
  list.sort((a, b) => b.score - a.score || a.km - b.km || a.orgId.localeCompare(b.orgId));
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

function notifyAdmin(c: Case, title: string, body: string, type: "unaccepted") {
  addNotification({ audience: "admin", caseId: c.id, type, title, body }, { once: true });
}

// Finds eligible organizations at `radius`, widening through the configured steps. Sets c.dispatch to
// a "ranking" round and returns its token, or ends the case as unaccepted and returns null.
function startRound(d: StoreData, c: Case, radius: number, nowMs: number, s: Settings, exclude: Set<string>): string | null {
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
      const profile = defaultProfile(c.urgency, c.ai?.required_capabilities);
      const weights = PROFILES[profile];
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
        profile,
        weightsSource: "default",
        ranked,
        wave: 0,
        round: (prev?.round ?? 0) + 1,
        filtered: filtered.slice(-60),
        paused: prev?.paused,
        overridden: prev?.overridden,
      };
      if (!prev) logEvent(d, c, c.ai ? `AI assessed: ${c.ai.species}, ${c.ai.urgency}, confidence ${Math.round(c.ai.confidence * 100)}%` : "Rule-based triage used", "AI", true);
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
      notifyAdmin(c, `No eligible organization: ${c.label}`, `${c.landmark}. ${reason}. See Nearby hospitals to contact someone by phone.`, "unaccepted");
      return null;
    }
    logEvent(d, c, `Radius widened to ${next} km`, "AI", true);
    r = next;
  }
}

function endExhausted(d: StoreData, c: Case, nowMs: number) {
  const dp = c.dispatch;
  c.status = "unaccepted";
  if (dp) {
    dp.phase = "exhausted";
    dp.exhaustedReason = "No organization accepted";
  }
  c.updatedAt = iso(nowMs);
  logEvent(d, c, `No organization accepted within ${dp?.radiusKm ?? 0} km: moved to the admin Unaccepted list`, "AI", true);
  notifyAdmin(c, `Unaccepted: ${c.label}`, `${c.landmark}. No organization accepted it within ${dp?.radiusKm ?? 0} km. Resume dispatch or send it to an organization by hand.`, "unaccepted");
}

// ---- Offers ----

function windowMin(c: Case, s: Settings): number {
  return c.urgency === "CRITICAL" ? s.criticalTimeoutMin : s.timeoutMin;
}

function sendOffer(d: StoreData, c: Case, r: RankedOrg, wave: number, nowMs: number, s: Settings) {
  const org = d.orgs.find((o) => o.id === r.orgId);
  if (!org) return;
  const minutes = windowMin(c, s);
  const offer: Offer = {
    id: `of-${nowMs.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`,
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
  addNotification({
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
function sendWaves(d: StoreData, c: Case, nowMs: number, s: Settings): boolean {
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

function applyRank(d: StoreData, c: Case, token: string, result: RankResult | null, nowMs: number, s: Settings): boolean {
  const dp = c.dispatch;
  if (!dp || dp.rankToken !== token || dp.phase !== "ranking") return false; // already applied or superseded
  // Gemini names a profile; code checks it is allowed for this case and looks the weights up.
  const pick = pickProfile(c.urgency, c.ai?.required_capabilities, result?.profile);
  const fromAi = result !== null && pick.source === "ai";
  const weights = PROFILES[pick.profile];
  dp.weights = weights;
  dp.profile = pick.profile;
  dp.weightsSource = fromAi ? "ai" : "default";
  dp.rationale = fromAi ? result!.rationale : undefined;
  const reasons = new Map<string, string>();
  // Per-organization reasons were written for the profile the model named; if it was not used, they are dropped.
  if (fromAi) result!.reasons.forEach((r) => reasons.set(r.id, r.reason));
  // The labels A, B, C were handed out in the order of the provisional ranking.
  const labels = dp.ranked.map((_, i) => labelOf(i));
  dp.ranked.forEach((r, i) => {
    r.score = scoreOf(r.factors, weights);
    r.why = reasons.get(labels[i]);
  });
  sortAndNumber(dp.ranked);
  dp.phase = "active";
  logEvent(d, c, `Ranking profile: ${PROFILE_LABEL[pick.profile]} (${fromAi ? "suggested by AI" : "default"}); ${FACTOR_KEYS.map((k) => `${FACTOR_LABEL[k].toLowerCase()} ${weights[k]}`).join(", ")}`, "AI", true);
  sendWaves(d, c, nowMs, s);
  c.updatedAt = iso(nowMs);
  return true;
}

const labelOf = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);

// The request carries labels and factor numbers only. The list is anonymous.
async function fetchWeights(c: Case, dp: Dispatch): Promise<RankResult | null> {
  if (!aiEnabledFlag()) return null;
  const body = {
    urgency: c.urgency,
    care_level: careLevelOf(c),
    capabilities: c.ai?.required_capabilities ?? [],
    radius_km: dp.radiusKm,
    candidates: dp.ranked.map((r, i) => ({ id: labelOf(i), factors: r.factors })),
  };
  const direct = serverRank();
  if (direct) {
    const json = (await direct(body).catch(() => null)) as { ok: boolean; data?: RankResult } | null;
    return json?.ok && json.data ? json.data : null;
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RANK_TIMEOUT_MS);
  try {
    const res = await fetch("/api/ai/rank", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const json = (await res.json()) as { ok: boolean; data?: RankResult };
    return json.ok && json.data ? json.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Runs the ranking request for a round this tab started. Safe to call twice: only the first result is applied.
export async function runRank(caseId: string, token: string): Promise<void> {
  let snapshot: { c: Case; dp: Dispatch } | null = null;
  await locked(() =>
    mutate((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (c?.dispatch && c.dispatch.rankToken === token && c.dispatch.phase === "ranking") snapshot = { c: structuredClone(c), dp: structuredClone(c.dispatch) };
      return false;
    }),
  );
  const snap = snapshot as { c: Case; dp: Dispatch } | null;
  // The model call runs without the server lock held, so dashboards keep working while it waits.
  const result = snap ? await outside(() => fetchWeights(snap.c, snap.dp)) : null;
  await locked(() => {
    const s = getSettings();
    mutate((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c) return false;
      return applyRank(d, c, token, result, Date.now(), s);
    });
  });
}

// ---- Advancing a case ----

// One step for one case, from the 2-second tick or after a decision. Returns the token of a ranking
// round this call started (the caller then runs the AI request), or undefined.
export function advanceCase(d: StoreData, c: Case, nowMs: number, s: Settings): { changed: boolean; token?: string } {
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
      addNotification({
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

// Called every couple of seconds by the engine component, and right after a decision.
export function tickDispatch(): void {
  const s = getSettings();
  const started: { caseId: string; token: string }[] = [];
  mutate((d) => {
    const nowMs = Date.now();
    let any = false;
    for (const c of d.cases) {
      const r = advanceCase(d, c, nowMs, s);
      if (r.token) started.push({ caseId: c.id, token: r.token });
      any = r.changed || any;
    }
    return any;
  });
  for (const x of started) background(() => runRank(x.caseId, x.token));
}

// Starts dispatch for one case. Idempotent: a case that already has a dispatch is not started again.
export async function dispatchCaseImpl(caseId: string): Promise<void> {
  let token: string | undefined;
  await locked(() => {
    const s = getSettings();
    mutate((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c) return false;
      const r = advanceCase(d, c, Date.now(), s);
      token = r.token;
      return r.changed;
    });
  });
  if (token) await runRank(caseId, token);
}

// ---- Admin overrides (all logged as "Admin overrode dispatch") ----

type Res = { ok: true } | { ok: false; error: string };
const fail = (error: string): Res => ({ ok: false, error });

function overrideLog(d: StoreData, c: Case, what: string, by: string) {
  if (c.dispatch) c.dispatch.overridden = true;
  logEvent(d, c, `Admin overrode dispatch: ${what}`, by, true);
}

export function pauseDispatchImpl(caseId: string, by = "Admin"): Res {
  let out: Res = fail("Case not found.");
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c?.dispatch) return false;
    c.dispatch.paused = true;
    overrideLog(d, c, "paused", by);
    out = { ok: true };
  });
  return out;
}

// Resume: un-pauses, and restarts an exhausted case from the first radius (people may have registered since).
export function resumeDispatchImpl(caseId: string, by = "Admin"): Res {
  const s = getSettings();
  let token: string | undefined;
  let out: Res = fail("Case not found.");
  mutate((d) => {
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
    c.updatedAt = new Date().toISOString();
    out = { ok: true };
  });
  if (token) {
    const t = token;
    background(() => runRank(caseId, t));
  }
  return out;
}

// Move a queued (not yet sent) organization up or down the ranking.
export function moveQueuedImpl(caseId: string, orgId: string, dir: -1 | 1, by = "Admin"): Res {
  let out: Res = fail("That organization is not queued.");
  mutate((d) => {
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
export function sendToOrgImpl(caseId: string, orgId: string, by = "Admin"): Res {
  const s = getSettings();
  let out: Res = fail("Case not found.");
  mutate((d) => {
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
      id: `of-${nowMs.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`,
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
    addNotification({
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
export function widenAndRerankImpl(caseId: string, by = "Admin"): Res {
  const s = getSettings();
  let token: string | undefined;
  let out: Res = fail("Case not found.");
  mutate((d) => {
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
  if (token) {
    const t = token;
    background(() => runRank(caseId, t));
  }
  return out;
}

// ---- Display helpers for the admin and organization screens ----

export type OrgDispatchState = "Queued" | "Sent" | "Seen" | "Declined" | "Timed out" | "Taken" | "Accepted" | "Passed";

export function orgDispatchState(c: Case, orgId: string): OrgDispatchState {
  const o = [...c.offers].reverse().find((x) => x.orgId === orgId);
  if (!o) return "Queued";
  switch (o.state) {
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Declined";
    case "timeout":
      return "Timed out";
    case "passed":
      return "Passed";
    case "cancelled":
      return "Taken";
    default:
      return o.seenAt ? "Seen" : "Sent";
  }
}

// An organization opened the offer.
export function markOfferSeenImpl(caseId: string, orgId: string): void {
  mutate((d) => {
    const o = d.cases.find((x) => x.id === caseId)?.offers.find((x) => x.orgId === orgId && x.state === "pending" && !x.seenAt);
    if (!o) return false;
    o.seenAt = new Date().toISOString();
  });
}

// Changes to shared data run on the server (see lib/backend.ts).
export const dispatchCase = action("dispatchCase", dispatchCaseImpl);
export const pauseDispatch = action("pauseDispatch", pauseDispatchImpl);
export const resumeDispatch = action("resumeDispatch", resumeDispatchImpl);
export const moveQueued = action("moveQueued", moveQueuedImpl);
export const sendToOrg = action("sendToOrg", sendToOrgImpl);
export const widenAndRerank = action("widenAndRerank", widenAndRerankImpl);
export const markOfferSeen = action("markOfferSeen", markOfferSeenImpl);
