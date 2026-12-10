import { useMemo, useSyncExternalStore } from "./reactHooks";
import { action, background, getItem, isLoaded, newToken, refresh, requestInfo, setItem, subscribeBackend } from "./backend";
import { findDuplicate } from "./duplicates";
import { emailTaken, hashSecret, phoneKey, phoneTaken, randomSalt } from "./accounts";
import { etaMinutes, VEHICLE_LABEL } from "./dispatch";
import { buildSeed } from "./mockData";
import { aiNeedsConfirm } from "./ai/merge";
import { CARE_LEVEL_LABEL, type AiAssessmentRecord } from "./ai/schemas";
import { tickOffers } from "./offers";
import { dispatchCaseImpl } from "./autoDispatch";
import { replaceMessages } from "./messages";
import { addNotification, removeNotifications, replaceNotifications } from "./notifications";
import { distanceKm } from "./routing";
import { SPECIES_LABEL, triage, type TriageResult } from "./triage";
import { isFlagged, verifyReport } from "./verify";
import { volunteerView } from "./volunteers";
import {
  isActiveRescue,
  isOpen,
  statusRank,
  type Animal,
  type Case,
  type CaseStatus,
  type Channel,
  type Fingerprint,
  type Location,
  type Org,
  type OrgKind,
  type Report,
  type StoreData,
  type TimelineEvent,
  type Urgency,
  type Verification,
  type VolunteerRec,
} from "./types";

// The shared store: cases, reports, animals, organizations and volunteers. It lives on the server
// (Supabase, see lib/backend.ts and lib/server/state.ts). Changes run on the server as actions; the
// browser holds only what its role may see and refreshes it every 2 seconds.

const KEY = "pawalert:v4"; // v4: one organization type, volunteer approval, no seed data (older keys are ignored)
const POLL_MS = 2000;
const EMPTY_DATA: StoreData = { animals: [], reports: [], cases: [], orgs: [], volunteers: [] };

function readRaw(): string | null {
  return getItem(KEY);
}

function writeRaw(raw: string) {
  setItem(KEY, raw);
}

function parse(raw: string | null): StoreData | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as StoreData;
    if (!Array.isArray(d.cases) || !Array.isArray(d.orgs) || !Array.isArray(d.volunteers)) return null;
    for (const o of d.orgs) o.type = migrateOrgKind(o.type as string);
    dropAiUnavailableWording(d);
    return d;
  } catch {
    return null;
  }
}

// Cases saved before Dec 10, 2026 put "AI unavailable" in the title, summary and timeline when Gemini could
// not answer. That wording is gone: those cases read like any rule-based case.
const OLD_LABEL = "Animal (AI unavailable)";
function dropAiUnavailableWording(d: StoreData): void {
  const fix = (t: string) => t.replaceAll(OLD_LABEL, SPECIES_LABEL.other);
  for (const c of d.cases) {
    if (c.label?.includes(OLD_LABEL)) c.label = fix(c.label);
    if (c.summary?.includes(OLD_LABEL)) c.summary = fix(c.summary);
  }
  for (const a of d.animals ?? []) {
    if (a.label?.includes(OLD_LABEL)) a.label = fix(a.label);
    for (const t of a.timeline ?? []) if (t.event === "AI unavailable: rule-based triage used") t.event = "Rule-based triage used";
  }
}

// Older accounts used other type names: vet hospital becomes Hospital, vet clinic becomes Veterinarian,
// everything else becomes NGO.
export function migrateOrgKind(t: string): OrgKind {
  if (t === "hospital" || t === "veterinarian" || t === "ngo") return t;
  if (t === "vet_hospital" || t === "vet hospital") return "hospital";
  if (t === "vet_clinic" || t === "vet clinic") return "veterinarian";
  return "ngo";
}

// Writes the demo data into every list the app keeps. Used on first load and by "Load demo data".
function applySeed(nowMs: number): StoreData {
  const seed = buildSeed(nowMs);
  writeRaw(JSON.stringify(seed.data));
  replaceNotifications(seed.notifications);
  replaceMessages(seed.messages);
  return seed.data;
}

// The server seeds an empty store with the demo data. A browser never seeds: before its first copy
// arrives it sees an empty store.
function load(): StoreData {
  const d = parse(readRaw());
  if (d) return d;
  return typeof window === "undefined" ? applySeed(Date.now()) : EMPTY_DATA;
}

function save(data: StoreData) {
  writeRaw(JSON.stringify(data));
}

// Compute and write in one step. Tabs of one browser share this storage and each read-modify-write is
// not atomic across tabs, so if another tab wrote between our read and our write we redo the change on
// the fresh data (a few tries) instead of overwriting it. `compute` returns the new data, or null to skip.
function txn(compute: (d: StoreData) => StoreData | null): void {
  for (let attempt = 0; attempt < 6; attempt++) {
    const raw0 = readRaw();
    const d = parse(raw0) ?? load();
    const out = compute(d);
    if (out === null) return;
    if (attempt < 5 && raw0 !== null && readRaw() !== raw0) continue;
    save(out);
    return;
  }
}

// Change the store in one step. `fn` edits the data in place; return false to skip saving.
export function mutate(fn: (d: StoreData) => boolean | void): void {
  txn((d) => (fn(d) === false ? null : d));
}

// Admin: put the demo data back: the one demo organization, no volunteers, no cases (the imported
// hospital listings are reloaded by the caller, see resetListings in lib/hospitals.ts).
export function resetDemoImpl(): void {
  applySeed(Date.now());
}

// Admin: a fresh start. Removes every case, report, animal timeline and offer (offers live on the
// cases), plus notifications, citizen messages and this device's "myReports" list. NGOs, volunteers
// and their logins, contacts and matching settings are kept.
export function clearAllCasesImpl(): void {
  const d = load();
  save({ ...d, cases: [], reports: [], animals: [] });
  replaceNotifications([]);
  replaceMessages([]);
}

// Admin: note that a case was referred to a directory listing by phone. Internal, and it does not
// change the case status.
export function logReferralImpl(caseId: string, listingName: string, note?: string): void {
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    const text = note?.trim()
      ? `Note on referral to ${listingName}: ${note.trim()}`
      : `Admin referred case to ${listingName} by phone`;
    logEvent(d, c, text, "Admin", true);
  });
}

// ---- Reading ----

export function getCases(): Case[] {
  return rankCases(load().cases);
}

export function getCase(id: string): Case | undefined {
  return load().cases.find((c) => c.id === id);
}

export function getSnapshotData(): StoreData {
  return load();
}

export function getOrg(id: string | undefined): Org | undefined {
  return id ? load().orgs.find((o) => o.id === id) : undefined;
}

const URGENCY_RANK: Record<Urgency, number> = { CRITICAL: 0, HIGH: 1, WATCH: 2, LOW: 3 };

export function rankCases(cases: Case[]): Case[] {
  return [...cases].sort(
    (a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.createdAt.localeCompare(b.createdAt),
  );
}

// ---- Timeline helper ----

export function logEvent(d: StoreData, c: Case, text: string, by: string, internal = false) {
  const a = d.animals.find((x) => x.id === c.animalId);
  const ev: TimelineEvent = { at: new Date().toISOString(), event: text, by, internal: internal || undefined };
  if (a) a.timeline.push(ev);
}

// ---- Creating reports ----

// The report ids this device filed earlier (used by the silent verification check).
function ownReportIdsOf(data: StoreData, deviceId: string | undefined): string[] {
  if (!deviceId) return [];
  return data.cases.flatMap((c) => (c.access ?? []).filter((a) => a.deviceId === deviceId && a.reportId).map((a) => a.reportId as string));
}

export interface NewReport {
  description: string;
  photoName?: string;
  photoThumb?: string;
  fingerprint?: Fingerprint;
  location: Location;
  reporterContact?: string;
  reporterName?: string;
  ai?: AiAssessmentRecord; // advisory Gemini result, already merged into `result` by the caller
  aiUnavailable?: boolean; // the AI was on but the call failed
  photoUnchecked?: boolean; // a photo was attached but the AI never looked at it (failed, timed out or switched off)
  answers: Record<string, string>;
  channel?: Channel;
}

function makeReport(input: NewReport, id: string, animalId: string, now: string): Report {
  return {
    id,
    animalId,
    channel: input.channel ?? "web",
    description: input.description,
    photoName: input.photoName,
    photoThumb: input.photoThumb,
    location: input.location,
    reporterContact: input.reporterContact,
    reporterName: input.reporterName,
    aiPhotoMatches: input.ai?.photo_matches_description,
    fingerprint: input.fingerprint,
    answers: input.answers,
    createdAt: now,
  };
}

// A case that passes the silent check is "verified" and goes out to NGOs. One that scores
// Suspicious, or that may duplicate another case, waits "under review" for an admin.
function entryStatus(v: Verification, possibleDuplicate: boolean): CaseStatus {
  return possibleDuplicate || v.label === "Suspicious" ? "under_review" : "verified";
}

function makeCase(
  report: Report,
  result: TriageResult,
  caseId: string,
  now: string,
  verification: Verification,
  possibleDuplicate?: { caseId: string; distanceM: number },
  ai?: AiAssessmentRecord,
  input_aiUnavailable = false,
  photoUnchecked = false,
): Case {
  const loc = report.location;
  return {
    id: caseId,
    animalId: report.animalId,
    reportIds: [report.id],
    species: result.species,
    label: result.speciesLabel ?? SPECIES_LABEL[result.species],
    urgency: result.urgency,
    confidence: result.confidence,
    parameters: result.parameters,
    summary: result.summary,
    firstAidScriptId: result.firstAidScriptId,
    serviceType: result.serviceType,
    landmark: loc.landmark || (loc.lat !== undefined ? "Shared GPS location" : "Location not given"),
    lat: loc.lat,
    lng: loc.lng,
    photoThumb: report.photoThumb,
    verification,
    possibleDuplicateOf: possibleDuplicate,
    // A photo nobody checked may not show an animal at all: a person confirms before relying on it.
    needsHumanConfirm: result.confidence < 0.75 || aiNeedsConfirm(ai) || photoUnchecked,
    ai,
    aiUnavailable: input_aiUnavailable || undefined,
    photoUnchecked: photoUnchecked || undefined,
    status: entryStatus(verification, Boolean(possibleDuplicate)),
    offers: [],
    createdAt: now,
    updatedAt: now,
  };
}

function makeAnimal(result: TriageResult, animalId: string, reportId: string, caseId: string, c: Case, now: string): Animal {
  const timeline: TimelineEvent[] = [
    { at: now, event: "Report received", by: "Reporter" },
    { at: now, event: `Triaged ${result.urgency}`, by: "System", internal: true },
    ...(c.ai
      ? [{ at: now, event: `AI assessed: ${CARE_LEVEL_LABEL[c.ai.care_level]}, ${c.ai.urgency}`, by: "AI", internal: true }]
      : []),
    {
      at: now,
      event:
        c.status === "under_review"
          ? `Silent check scored ${c.verification?.label ?? "Needs review"}: waiting for an admin to review`
          : `Silent check passed: ${c.verification?.label ?? "Verified"}`,
      by: "System",
      internal: true,
    },
  ];
  return {
    id: animalId,
    species: result.species,
    label: result.speciesLabel ?? SPECIES_LABEL[result.species],
    identitySignals: [],
    currentLocationType: "street",
    reportIds: [reportId],
    caseIds: [caseId],
    timeline,
  };
}

// Creates the Animal, Report and Case together. The offer engine (lib/offers.ts) picks it up from there.
export function addReportImpl(
  input: NewReport,
  result: TriageResult,
  opts?: { possibleDuplicate?: { caseId: string; distanceM: number } },
): { case: Case; reportId: string } {
  const now = new Date().toISOString();
  const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const animalId = `a-${stamp}`;
  const reportId = `r-${stamp}`;
  const caseId = `c-${stamp}`;
  let c!: Case;
  let keepReport!: Report;
  let keepAnimal!: Animal;

  txn((data) => {
    const report = makeReport(input, reportId, animalId, now);
    keepReport = report;
    // Silent verification: never blocks first-aid guidance, never shown to the citizen.
    const verification = verifyReport(report, {
      now: Date.now(),
      reports: data.reports,
      ownReportIds: ownReportIdsOf(data, requestInfo().deviceId),
      selfId: reportId,
    });
    const dupe = opts?.possibleDuplicate;
    c = makeCase(report, result, caseId, now, verification, dupe, input.ai, input.aiUnavailable, input.photoUnchecked);
    const animal = makeAnimal(result, animalId, reportId, caseId, c, now);
    keepAnimal = animal;
    if (dupe) {
      animal.timeline.push({
        at: now,
        event: `Possible duplicate of #${dupe.caseId}: ${dupe.distanceM.toFixed(1)} m away, no photo comparison was possible`,
        by: "System",
        internal: true,
      });
    }
    return { ...data, animals: [...data.animals, animal], reports: [...data.reports, report], cases: [...data.cases, c] };
  });
  void keepReport;
  void keepAnimal;
  notifyNewCase(c);
  // Start dispatch now, at submit time, so a verified case does not wait for a dashboard timer. It is
  // idempotent and the 2-second tick would start it anyway. (A Suspicious or possible-duplicate case is
  // "under_review" and is skipped until a person releases it.)
  background(() => dispatchCaseImpl(caseId));
  return { case: c, reportId };
}

// The citizen's submit, on the server: duplicate check against every case (the browser only sees its
// own), then merge or create, and a tracking token tied to this device. Returns what the success screen
// needs. The token is the citizen's link to the case from any device (/track/<token>).
export function fileReportImpl(input: NewReport, result: TriageResult): { caseId: string; reportId: string; merged: boolean; token: string } {
  const info = requestInfo();
  const token = newToken();
  const data = load();
  const dup = findDuplicate(input.location.lat, input.location.lng, input.fingerprint, data.cases, data.reports);
  let out: { caseId: string; reportId: string; merged: boolean } | null = null;
  if (dup?.kind === "merge") {
    const m = mergeReportImpl(dup.case.id, input, { distanceM: dup.distanceM, similarity: dup.similarity });
    if (m) out = { caseId: m.case.id, reportId: m.reportId, merged: true };
  }
  if (!out) {
    const created = addReportImpl(input, result, dup?.kind === "possible" ? { possibleDuplicate: { caseId: dup.case.id, distanceM: dup.distanceM } } : undefined);
    out = { caseId: created.case.id, reportId: created.reportId, merged: false };
  }
  const caseId = out.caseId;
  const reportId = out.reportId;
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    c.access = [...(c.access ?? []), { deviceId: info.deviceId, token, reportId }];
  });
  return { ...out, token };
}

// Duplicate found: attach the report to the existing case as an "Additional report" (PRD 9.1).
export function mergeReportImpl(
  caseId: string,
  input: NewReport,
  meta: { distanceM: number; similarity: number },
): { case: Case; reportId: string } | undefined {
  const data = load();
  const target = data.cases.find((c) => c.id === caseId);
  if (!target) return undefined;
  const now = new Date().toISOString();
  const reportId = `r-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const report = makeReport(input, reportId, target.animalId, now);

  target.reportIds.push(reportId);
  target.photoThumb = target.photoThumb ?? report.photoThumb;
  target.updatedAt = now;
  // The extra report corroborates the first one, so re-score it (a human decision is kept).
  const first = data.reports.find((r) => r.id === target.reportIds[0]);
  if (first) {
    const rescored = verifyReport(first, { now: Date.now(), reports: [...data.reports, report], selfId: first.id });
    target.verification = { ...rescored, decision: target.verification?.decision };
  }
  const animal = data.animals.find((a) => a.id === target.animalId);
  animal?.reportIds.push(reportId);
  animal?.timeline.push(
    { at: now, event: "Additional report received", by: "Reporter" },
    {
      at: now,
      event: `Merged automatically: ${meta.distanceM.toFixed(1)} m away, photo similarity ${meta.similarity}%`,
      by: "System",
      internal: true,
    },
  );
  data.reports.push(report);
  save(data);

  addNotification({
    audience: "citizen",
    caseId,
    type: "merged",
    title: "Report merged",
    body: "This animal is already being handled. Your report was added to the existing case.",
  });
  addNotification({
    audience: "admin",
    caseId,
    type: "merged_report",
    title: "Citizen added a report",
    body: `Merged automatically: ${meta.distanceM.toFixed(0)} m away, photo similarity ${meta.similarity}%.`,
  });
  return { case: target, reportId };
}

// Admin override (PRD 9.1): split every additional report back out into its own case.
export function undoMergeImpl(caseId: string): void {
  const data = load();
  const target = data.cases.find((c) => c.id === caseId);
  if (!target || target.reportIds.length < 2) return;

  const now = new Date().toISOString();
  const extraIds = target.reportIds.slice(1);
  const base = Date.now().toString(36);
  const fresh: Case[] = []; // restored cases that never existed on their own, so they need notifications

  extraIds.forEach((rid, i) => {
    const ri = data.reports.findIndex((r) => r.id === rid);
    if (ri < 0) return;
    const r = data.reports[ri];
    const result = triage({
      description: r.description,
      fileName: r.photoName,
      answers: r.answers,
      location: r.location,
      sos: r.channel === "sos",
    });
    // A case an admin merged keeps its original ids, so its notifications come back with it.
    const animalId = r.mergedFrom?.animalId ?? `a-${base}${i}`;
    const newCaseId = r.mergedFrom?.caseId ?? `c-${base}${i}`;
    const moved: Report = { ...r, animalId, mergedFrom: undefined };
    data.reports[ri] = moved;
    const verification = verifyReport(moved, { now: Date.now(), reports: data.reports, selfId: rid });
    const restored = makeCase(moved, result, newCaseId, r.createdAt, verification);
    data.animals.push(makeAnimal(result, animalId, rid, newCaseId, restored, now));
    data.cases.push(restored);
    if (!r.mergedFrom) fresh.push(restored);
  });

  const animal = data.animals.find((a) => a.id === target.animalId);
  if (animal) {
    animal.reportIds = animal.reportIds.filter((id) => !extraIds.includes(id));
    animal.timeline.push({ at: now, event: "Merge undone by an admin", by: "Admin", internal: true });
  }
  target.reportIds = [target.reportIds[0]];
  target.updatedAt = now;
  save(data);
  // The merge no longer applies: drop its notifications, and give auto-merged reports their own.
  removeNotifications((n) => n.caseId === caseId && (n.type === "merged" || n.type === "merged_report"));
  fresh.forEach(notifyNewCase);
}

// An admin confirms a "possible duplicate": the flagged case is folded into the other one.
export function mergeCaseIntoImpl(sourceId: string, targetId: string): void {
  const data = load();
  const s = data.cases.find((c) => c.id === sourceId);
  const t = data.cases.find((c) => c.id === targetId);
  if (!s || !t || s.id === t.id) return;
  const now = new Date().toISOString();
  const moving = new Set(s.reportIds);
  const dist = s.possibleDuplicateOf?.distanceM;

  const tAnimal = data.animals.find((a) => a.id === t.animalId);
  tAnimal?.reportIds.push(...s.reportIds);
  tAnimal?.timeline.push(
    { at: now, event: "Additional report received", by: "Reporter" },
    {
      at: now,
      event: `Merged by an admin after review${dist !== undefined ? `: ${dist.toFixed(1)} m away` : ""}, no photo comparison was possible`,
      by: "Admin",
      internal: true,
    },
  );
  data.reports = data.reports.map((r) =>
    moving.has(r.id) ? { ...r, animalId: t.animalId, mergedFrom: { caseId: s.id, animalId: s.animalId } } : r,
  );
  t.reportIds.push(...s.reportIds);
  t.photoThumb = t.photoThumb ?? s.photoThumb;
  t.updatedAt = now;
  data.animals = data.animals.filter((a) => a.id !== s.animalId);
  data.cases = data.cases.filter((c) => c.id !== sourceId);
  save(data);

  addNotification({
    audience: "citizen",
    caseId: targetId,
    type: "merged",
    title: "Report merged",
    body: "This animal is already being handled. Your report was added to the existing case.",
  });
  addNotification({
    audience: "admin",
    caseId: targetId,
    type: "merged_report",
    title: "Possible duplicate merged",
    body: `${s.label} at ${s.landmark} was merged into this case.`,
  });
}

// "Not a duplicate": the case goes on to the normal flow.
export function dismissDuplicateImpl(caseId: string): void {
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c) return false;
    c.possibleDuplicateOf = undefined;
    if (c.status === "under_review" && c.verification?.label !== "Suspicious") c.status = "verified";
    c.updatedAt = new Date().toISOString();
    logEvent(d, c, "Not a duplicate (confirmed by an admin)", "Admin", true);
  });
  tickOffers();
}

// ---- Admin: verification and triage overrides ----

// Human override of the silent verification score (PRD 9.2). Records who decided, when, and why.
export function setVerificationDecisionImpl(id: string, decision: "genuine" | "fake", by = "Admin"): void {
  let label = "";
  mutate((d) => {
    const c = d.cases.find((x) => x.id === id);
    if (!c?.verification) return false;
    const now = new Date().toISOString();
    c.verification = { ...c.verification, decision: { by, decision, at: now } };
    label = c.label;
    if (decision === "genuine") {
      if (c.status === "under_review" && !c.possibleDuplicateOf) c.status = "verified"; // the offer engine takes it from here
      logEvent(d, c, `Marked genuine by ${by}`, by, true);
    } else {
      // Fake: hidden from everyone, and any open offers are withdrawn.
      c.status = "flagged_fake";
      for (const o of c.offers) {
        if (o.state === "pending") {
          o.state = "cancelled";
          o.reason = "Case flagged as fake";
          o.decidedAt = now;
          addNotification({
            audience: "ngo",
            recipientId: o.orgId,
            caseId: c.id,
            type: "offer_cancelled",
            title: "Offer withdrawn",
            body: "The platform withdrew this case.",
          });
        }
      }
      logEvent(d, c, `Flagged as fake by ${by}`, by, true);
    }
    c.updatedAt = now;
  });
  if (decision === "genuine") tickOffers(); // a case released by an admin is offered at once
  if (decision === "fake") {
    addNotification({
      audience: "admin",
      caseId: id,
      type: "flagged",
      title: `Case flagged as fake: ${label}`,
      body: `Flagged by ${by} and hidden from organizations.`,
    });
  }
}

export function confirmTriageImpl(id: string, by = "Admin"): void {
  mutate((d) => {
    const c = d.cases.find((x) => x.id === id);
    if (!c) return false;
    c.needsHumanConfirm = false;
    c.updatedAt = new Date().toISOString();
    logEvent(d, c, "Triage confirmed by an admin", by, true);
  });
}

// ---- Volunteers: assignment and field work ----

export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

// An organization gives an accepted case to one of its own approved volunteers. The volunteer then accepts or declines.
export function assignVolunteerImpl(caseId: string, volunteerId: string, by: string): ActionResult {
  let out: ActionResult = fail("Case not found.");
  let name = "";
  let task = "";
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const v = d.volunteers.find((x) => x.id === volunteerId);
    if (!c || !v) return false;
    if (c.status !== "accepted") {
      out = fail("This case is not waiting for a volunteer.");
      return false;
    }
    if (v.orgId !== c.acceptedByOrgId) {
      out = fail("That volunteer belongs to another organization.");
      return false;
    }
    if (v.approval === "pending") {
      out = fail(`${v.name} has not been approved yet.`);
      return false;
    }
    if (!v.onShift) {
      out = fail(`${v.name} is off shift.`);
      return false;
    }
    if (d.cases.some((x) => x.rescuer?.id === v.id && isActiveRescue(x.status))) {
      out = fail(`${v.name} is already on a task.`);
      return false;
    }
    const view = volunteerView(v);
    c.rescuer = { id: v.id, name: v.name, vehicle: view.vehicle, phone: v.phone };
    c.volunteerResponse = "pending";
    c.etaMinutes = etaMinutes(view, c);
    c.status = "volunteer_assigned";
    c.updatedAt = new Date().toISOString();
    // Internal until the volunteer accepts: the citizen is not shown a name that may still decline.
    logEvent(d, c, `Volunteer assigned: ${v.name}`, by, true);
    name = v.name;
    task = `${c.label}, ${c.landmark}`;
    out = { ok: true };
  });
  if (out.ok) {
    addNotification({
      audience: "volunteer",
      recipientId: volunteerId,
      caseId,
      type: "volunteer_task",
      title: "New task",
      body: `${task}. Accept or decline.`,
    });
    void name;
  }
  return out;
}

// The volunteer says yes or no. A yes tells the citizen who is coming, with a Call button.
export function volunteerRespondImpl(caseId: string, volunteerId: string, accept: boolean): ActionResult {
  let out: ActionResult = fail("Task not found.");
  let info: { name: string; vehicle: string; phone: string; eta: number; orgId: string } | null = null;
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c || c.rescuer?.id !== volunteerId || c.status !== "volunteer_assigned") return false;
    const v = d.volunteers.find((x) => x.id === volunteerId);
    if (!v) return false;
    const now = new Date().toISOString();
    if (accept) {
      c.volunteerResponse = "accepted";
      c.etaMinutes = etaMinutes(volunteerView(v), c);
      logEvent(d, c, `${v.name} accepted the task`, v.name);
      info = {
        name: v.name,
        vehicle: VEHICLE_LABEL[c.rescuer.vehicle],
        phone: v.phone,
        eta: c.etaMinutes,
        orgId: c.acceptedByOrgId ?? "",
      };
    } else {
      c.rescuer = undefined;
      c.volunteerResponse = undefined;
      c.etaMinutes = undefined;
      c.status = "accepted";
      logEvent(d, c, `${v.name} declined the task`, v.name, true);
      info = { name: v.name, vehicle: "", phone: v.phone, eta: 0, orgId: c.acceptedByOrgId ?? "" };
    }
    c.updatedAt = now;
    out = { ok: true };
  });
  const i = info as { name: string; vehicle: string; phone: string; eta: number; orgId: string } | null;
  if (out.ok && i) {
    if (accept) {
      addNotification({
        audience: "citizen",
        caseId,
        type: "rescuer_assigned",
        title: "Rescuer assigned",
        body: `${i.name} is on the way. Vehicle: ${i.vehicle}. Call: ${i.phone}. ETA ${i.eta} min.`,
        callPhone: i.phone,
      });
      addNotification({
        audience: "ngo",
        recipientId: i.orgId,
        caseId,
        type: "volunteer_accepted",
        title: `${i.name} accepted`,
        body: "The volunteer accepted the task.",
      });
    } else {
      addNotification({
        audience: "ngo",
        recipientId: i.orgId,
        caseId,
        type: "volunteer_declined",
        title: `${i.name} declined`,
        body: "Assign another volunteer.",
      });
    }
  }
  return out;
}

export type FieldStep = "on_the_way" | "arrived" | "rescued" | "handed_to_vet";

// The volunteer moves the case along in the field. Each step is logged and the right people are told.
export function volunteerAdvanceImpl(caseId: string, volunteerId: string, step: FieldStep): ActionResult {
  let out: ActionResult = fail("Task not found.");
  let notify: { name: string; orgId: string; eta: number } | null = null;
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const v = d.volunteers.find((x) => x.id === volunteerId);
    if (!c || !v || c.rescuer?.id !== volunteerId) return false;
    if (c.volunteerResponse !== "accepted") {
      out = fail("Accept the task first.");
      return false;
    }
    const now = new Date().toISOString();
    const r = statusRank(c.status);
    if (step === "on_the_way") {
      if (c.status !== "volunteer_assigned") return false;
      const eta = etaMinutes(volunteerView(v), c);
      c.status = "on_the_way";
      c.acceptedAt = now; // live tracking starts here
      c.startLat = v.lat;
      c.startLng = v.lng;
      c.etaMinutes = eta;
      c.etaSeconds = eta * 60;
      logEvent(d, c, "On the way", v.name);
    } else if (step === "arrived") {
      if (r < 5 || r >= 6) return false;
      c.status = "arrived";
      logEvent(d, c, "Arrived", v.name);
    } else {
      if (r < 5 || r > 6) return false;
      c.status = "rescued";
      c.outcome = step === "handed_to_vet" ? "handed_to_vet" : "rescued";
      logEvent(d, c, step === "handed_to_vet" ? "Handed to a vet" : "Rescued", v.name);
    }
    c.updatedAt = now;
    notify = { name: v.name, orgId: c.acceptedByOrgId ?? "", eta: c.etaMinutes ?? 0 };
    out = { ok: true };
  });
  const n = notify as { name: string; orgId: string; eta: number } | null;
  if (out.ok && n) {
    if (step === "on_the_way") {
      addNotification({
        audience: "citizen",
        caseId,
        type: "on_the_way",
        title: "On the way",
        body: `Live ETA ${n.eta} min. Watch ${n.name} on the map.`,
      });
    } else if (step === "arrived") {
      addNotification({ audience: "citizen", caseId, type: "arrived", title: "Rescuer arrived", body: `${n.name} is at the location.` });
    } else {
      addNotification({
        audience: "citizen",
        caseId,
        type: "rescued",
        title: step === "handed_to_vet" ? "Handed to a vet" : "Animal rescued",
        body:
          step === "handed_to_vet"
            ? "The animal was taken to a vet for treatment. Thank you for reporting."
            : "The animal has been rescued. Thank you for reporting.",
      });
    }
    addNotification({
      audience: "ngo",
      recipientId: n.orgId,
      caseId,
      type: "case_update",
      title: `${n.name}: ${step.replace(/_/g, " ")}`,
      body: "Status updated by the volunteer.",
    });
  }
  return out;
}

// An NGO takes the assignment back (before the volunteer sets off).
export function unassignVolunteerImpl(caseId: string, by: string): ActionResult {
  let out: ActionResult = fail("Case not found.");
  let volunteerId = "";
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c?.rescuer || c.status !== "volunteer_assigned") return false;
    volunteerId = c.rescuer.id;
    logEvent(d, c, `${c.rescuer.name} was taken off the task`, by, true);
    c.rescuer = undefined;
    c.volunteerResponse = undefined;
    c.etaMinutes = undefined;
    c.status = "accepted";
    c.updatedAt = new Date().toISOString();
    out = { ok: true };
  });
  if (out.ok) {
    addNotification({
      audience: "volunteer",
      recipientId: volunteerId,
      caseId,
      type: "task_cancelled",
      title: "Task cancelled",
      body: "Your organization took you off this task.",
    });
  }
  return out;
}

// Admin-approved preemption: a volunteer leaves a lower-priority case for a CRITICAL one (same NGO).
export function reassignVolunteerImpl(fromCaseId: string, toCaseId: string, volunteerId: string, by = "Admin"): ActionResult {
  let ok = false;
  mutate((d) => {
    const c = d.cases.find((x) => x.id === fromCaseId);
    if (!c?.rescuer || c.rescuer.id !== volunteerId) return false;
    logEvent(d, c, `${c.rescuer.name} reassigned to a more urgent case (approved by ${by})`, by, true);
    logEvent(d, c, "Your rescuer was sent to a more urgent case. We are finding another.", by);
    c.rescuer = undefined;
    c.volunteerResponse = undefined;
    c.etaMinutes = undefined;
    c.etaSeconds = undefined;
    c.acceptedAt = undefined;
    c.startLat = undefined;
    c.startLng = undefined;
    c.status = "accepted";
    c.updatedAt = new Date().toISOString();
    ok = true;
  });
  if (!ok) return fail("Case not found.");
  addNotification({
    audience: "citizen",
    caseId: fromCaseId,
    type: "rescuer_reassigned",
    title: "Rescuer reassigned",
    body: "Your rescuer was sent to a more urgent case. We are finding another one for you.",
  });
  addNotification({
    audience: "volunteer",
    recipientId: volunteerId,
    caseId: fromCaseId,
    type: "task_cancelled",
    title: "Task cancelled",
    body: "You were moved to a more urgent case.",
  });
  return assignVolunteerImpl(toCaseId, volunteerId, by);
}

export function closeCaseImpl(caseId: string, by: string): void {
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c || c.status !== "rescued") return false;
    c.status = "closed";
    c.updatedAt = new Date().toISOString();
    logEvent(d, c, "Case closed", by);
  });
}

// ---- NGOs and volunteers ----

export function addOrg(org: Org): void {
  mutate((d) => {
    d.orgs.push(org);
  });
}

type Reg = { ok: true; id: string; name: string } | { ok: false; error: string };
const text = (x: unknown, max = 200): string => (typeof x === "string" ? x.trim().slice(0, max) : "");
const num = (x: unknown, dflt: number): number => (typeof x === "number" && Number.isFinite(x) ? x : dflt);
const strList = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string").slice(0, 20) : []);

// Public sign-up, run on the server: the password is hashed here and the account always starts
// unverified. Fields the organization may not set itself (verification, demo flags) are ignored.
export async function registerOrgImpl(draft: Partial<Org>, password: string): Promise<Reg> {
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return { ok: false, error: "Use a password of at least 8 characters." };
  const email = text(draft.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !text(draft.name)) return { ok: false, error: "Check the name and email." };
  if (emailTaken(load(), email)) return { ok: false, error: "An organization with this email is already registered" };
  const salt = randomSalt();
  const passwordHash = await hashSecret(password, salt);
  const type: OrgKind = draft.type === "hospital" || draft.type === "veterinarian" ? draft.type : "ngo";
  const org: Org = {
    id: `org-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    name: text(draft.name, 120),
    type,
    registrationNumber: text(draft.registrationNumber, 60),
    contactPerson: text(draft.contactPerson, 80),
    phone: text(draft.phone, 30),
    email,
    address: text(draft.address, 300),
    serviceArea: text(draft.serviceArea, 120),
    lat: num(draft.lat, 12.9716),
    lng: num(draft.lng, 77.5946),
    species: strList(draft.species),
    kennels: { total: Math.max(0, Math.min(999, num(draft.kennels?.total, 0))), used: 0 },
    open24x7: draft.open24x7 === true,
    emergency: type === "ngo" ? undefined : draft.emergency === true,
    salt,
    passwordHash,
    verified: false,
    createdAt: new Date().toISOString(),
  };
  mutate((d) => {
    if (d.orgs.some((o) => o.email.toLowerCase() === email)) return false;
    d.orgs.push(org);
  });
  return { ok: true, id: org.id, name: org.name };
}

// A volunteer's request to join an organization, run on the server. The PIN is hashed here; the request
// waits for the organization's approval.
export async function registerVolunteerImpl(draft: Partial<VolunteerRec>, pin: string): Promise<Reg> {
  if (typeof pin !== "string" || !/^\d{4,8}$/.test(pin)) return { ok: false, error: "The PIN is 4 to 8 digits." };
  const data = load();
  const org = data.orgs.find((o) => o.id === draft.orgId);
  if (!org) return { ok: false, error: "Choose an organization." };
  const phone = text(draft.phone, 30);
  if (phoneKey(phone).length < 10 || !text(draft.name)) return { ok: false, error: "Check the name and phone." };
  if (phoneTaken(data, phone)) return { ok: false, error: "A volunteer with this phone is already registered" };
  const salt = randomSalt();
  const pinHash = await hashSecret(pin, salt);
  const vehicle = draft.vehicle === "bike" || draft.vehicle === "car" || draft.vehicle === "van" ? draft.vehicle : "none";
  const rec: VolunteerRec = {
    id: `vol-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    orgId: org.id,
    name: text(draft.name, 80),
    phone,
    area: text(draft.area, 120),
    // Their base is near the organization they volunteer with (there is no geocoding here).
    lat: org.lat + (Math.random() - 0.5) * 0.02,
    lng: org.lng + (Math.random() - 0.5) * 0.02,
    skills: strList(draft.skills),
    animals: strList(draft.animals),
    vehicle,
    days: strList(draft.days),
    from: text(draft.from, 5),
    to: text(draft.to, 5),
    languages: strList(draft.languages),
    onShift: false,
    approval: "pending",
    reliability: 0.7, // private: only nudges matching
    salt,
    pinHash,
    createdAt: new Date().toISOString(),
  };
  mutate((d) => {
    if (d.volunteers.some((x) => phoneKey(x.phone) === phoneKey(phone))) return false;
    d.volunteers.push(rec);
  });
  return { ok: true, id: rec.id, name: rec.name };
}

export function updateOrgImpl(id: string, patch: Partial<Omit<Org, "id">>): void {
  mutate((d) => {
    const o = d.orgs.find((x) => x.id === id);
    if (!o) return false;
    Object.assign(o, patch);
  });
}

export function setOrgVerifiedImpl(id: string, verified: boolean): void {
  updateOrg(id, { verified });
}

export function addVolunteer(v: VolunteerRec): void {
  mutate((d) => {
    d.volunteers.push(v);
  });
}

// An organization answers a volunteer's request to join. Declining removes the request.
export function decideVolunteerImpl(id: string, approve: boolean): void {
  mutate((d) => {
    const i = d.volunteers.findIndex((x) => x.id === id);
    if (i < 0) return false;
    if (approve) {
      d.volunteers[i].approval = "approved";
      d.volunteers[i].onShift = true;
    } else {
      d.volunteers.splice(i, 1);
    }
  });
}

export function setVolunteerOnShiftImpl(id: string, onShift: boolean): void {
  mutate((d) => {
    const v = d.volunteers.find((x) => x.id === id);
    if (!v) return false;
    v.onShift = onShift;
  });
}

// ---- Notifications for new cases ----

function notifyNewCase(c: Case) {
  addNotification({
    audience: "citizen",
    caseId: c.id,
    type: "received",
    title: "Report received",
    body: "We have your report and are checking it now.",
  });
  addNotification({
    audience: "citizen",
    caseId: c.id,
    type: "triaged",
    title: "Report checked", // the citizen never sees the urgency, the AI or the verification
    body: "Follow the first-aid steps while help is arranged.",
  });
  addNotification({
    audience: "admin",
    caseId: c.id,
    type: "new_case",
    title: `New ${c.urgency} case: ${c.label}`,
    body: c.landmark,
  });
  if (c.status === "under_review") {
    addNotification({
      audience: "admin",
      caseId: c.id,
      type: c.possibleDuplicateOf ? "possible_duplicate" : "under_review",
      title: c.possibleDuplicateOf ? `Possible duplicate of #${c.possibleDuplicateOf.caseId}` : "Needs review",
      body: c.possibleDuplicateOf
        ? `${c.possibleDuplicateOf.distanceM.toFixed(0)} m from an open case, and the photo could not be compared. Confirm or dismiss.`
        : "The silent check scored this report Suspicious. Mark it genuine or flag it as fake.",
    });
  }
  if (c.needsHumanConfirm) {
    addNotification(
      {
        audience: "admin",
        caseId: c.id,
        type: "needs_confirm",
        title: `Needs confirm: ${c.label}`,
        body: `Confidence ${Math.round(c.confidence * 100)}% is below 75%. A person must confirm before a volunteer is sent.`,
      },
      { once: true },
    );
  }
}

// Time-based admin alerts. Run on an interval while any dashboard is open. Each fires once per case.
export function checkOverdueCases(): void {
  const now = Date.now();
  for (const c of load().cases) {
    if (!isOpen(c.status) || isFlagged(c)) continue;
    if (c.urgency === "CRITICAL" && statusRank(c.status) < 3 && now - new Date(c.createdAt).getTime() > 2 * 60_000) {
      addNotification(
        {
          audience: "admin",
          caseId: c.id,
          type: "critical_waiting",
          title: `CRITICAL case waiting: ${c.label}`,
          body: `${c.landmark}. No organization has accepted it after more than 2 minutes.`,
        },
        { once: true },
      );
    }
  }
}

// ---- Demo: a surge of reports at once ----

const SURGE = [
  { description: "Dog hit by a car on Hosur Road, bleeding and cannot stand", photo: "dog-surge.jpg", landmark: "Hosur Road, Bommanahalli", lat: 12.9, lng: 77.628 },
  { description: "Cow down on the highway near Electronic City, cannot stand", photo: "cow-surge.jpg", landmark: "Electronic City flyover", lat: 12.848, lng: 77.658 },
  { description: "Kitten alone in a drain in Koramangala, thin and crying", photo: "kitten-surge.jpg", landmark: "5th Block, Koramangala", lat: 12.9334, lng: 77.6275 },
  { description: "Kite tangled in manja on a terrace in Basavanagudi, injured wing", photo: "kite-surge.jpg", landmark: "Gandhi Bazaar, Basavanagudi", lat: 12.9432, lng: 77.5752 },
  { description: "Dog limping badly near Indiranagar metro, in traffic", photo: "dog-limp-surge.jpg", landmark: "Indiranagar metro", lat: 12.9788, lng: 77.6416 },
  { description: "Healthy dog resting near the park in Jayanagar, friendly", photo: "dog-park-surge.jpg", landmark: "Jayanagar 3rd Block park", lat: 12.9261, lng: 77.5953 },
];

export function simulateSurgeImpl(): number {
  for (const r of SURGE) {
    const location = { lat: r.lat, lng: r.lng, landmark: r.landmark };
    const result = triage({ description: r.description, fileName: r.photo, answers: {}, location });
    addReport({ description: r.description, photoName: r.photo, location, answers: {}, channel: "web" }, result);
  }
  return SURGE.length;
}

// Distance helper used by the dashboards (straight line, km, one decimal).
export function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  return Math.round(distanceKm(aLat, aLng, bLat, bLng) * 10) / 10;
}

// ---- React hook ----

let cacheRaw: string | null | undefined;
let cacheData: StoreData | null = null;
let pollTimer: ReturnType<typeof setInterval> | undefined;
const hookListeners = new Set<() => void>();

// One shared 2-second refresh from the server while anything is subscribed. Components re-render only
// when the data they get actually changed.
function subscribe(cb: () => void) {
  hookListeners.add(cb);
  const off = subscribeBackend(cb);
  if (!pollTimer) {
    void refresh();
    pollTimer = setInterval(() => void refresh(), POLL_MS);
  }
  return () => {
    off();
    hookListeners.delete(cb);
    if (hookListeners.size === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };
}

function getSnapshot(): StoreData | null {
  if (!isLoaded()) return null;
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheData = parse(raw) ?? EMPTY_DATA;
  }
  return cacheData;
}

// Returns null on the server and until the first copy arrives from the server.
export function useStore(): StoreData | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function useCases(): Case[] | null {
  const data = useStore();
  // Memoized on the stored data, so the 2-second refresh does not hand every consumer a new array.
  return useMemo(() => (data ? rankCases(data.cases) : null), [data]);
}

// Changes to shared data run on the server (see lib/backend.ts).
export const resetDemo = action("resetDemo", resetDemoImpl);
export const clearAllCases = action("clearAllCases", clearAllCasesImpl);
export const logReferral = action("logReferral", logReferralImpl);
export const addReport = action("addReport", addReportImpl);
export const mergeReport = action("mergeReport", mergeReportImpl);
export const undoMerge = action("undoMerge", undoMergeImpl);
export const mergeCaseInto = action("mergeCaseInto", mergeCaseIntoImpl);
export const dismissDuplicate = action("dismissDuplicate", dismissDuplicateImpl);
export const setVerificationDecision = action("setVerificationDecision", setVerificationDecisionImpl);
export const confirmTriage = action("confirmTriage", confirmTriageImpl);
export const assignVolunteer = action("assignVolunteer", assignVolunteerImpl);
export const volunteerRespond = action("volunteerRespond", volunteerRespondImpl);
export const volunteerAdvance = action("volunteerAdvance", volunteerAdvanceImpl);
export const unassignVolunteer = action("unassignVolunteer", unassignVolunteerImpl);
export const reassignVolunteer = action("reassignVolunteer", reassignVolunteerImpl);
export const closeCase = action("closeCase", closeCaseImpl);
export const updateOrg = action("updateOrg", updateOrgImpl);
export const setOrgVerified = action("setOrgVerified", setOrgVerifiedImpl);
export const decideVolunteer = action("decideVolunteer", decideVolunteerImpl);
export const setVolunteerOnShift = action("setVolunteerOnShift", setVolunteerOnShiftImpl);
export const simulateSurge = action("simulateSurge", simulateSurgeImpl);
export const fileReport = action("fileReport", fileReportImpl);
export const registerOrg = action("registerOrg", registerOrgImpl);
export const registerVolunteer = action("registerVolunteer", registerVolunteerImpl);
