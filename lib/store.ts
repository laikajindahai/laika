import { useEffect, useSyncExternalStore } from "react";
import { contacts, getContact, getOrg } from "./contacts";
import { buildSeed } from "./mockData";
import { readMyReportIds } from "./myReports";
import { distanceKm, matchService } from "./routing";
import { SPECIES_LABEL, triage, type TriageResult } from "./triage";
import { verifyReport } from "./verify";
import type {
  Animal,
  Case,
  CaseStatus,
  Channel,
  Fingerprint,
  Location,
  Report,
  StoreData,
  TimelineEvent,
  Urgency,
  Verification,
} from "./types";

// localStorage-backed store, seeded from mockData. Client-only: every function that touches
// storage must run in an event handler or effect, never during server render.

const KEY = "pawalert:v2";
const POLL_MS = 2000;
let memoryRaw: string | null = null; // fallback when localStorage is blocked
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? memoryRaw;
  } catch {
    return memoryRaw;
  }
}

function writeRaw(raw: string) {
  memoryRaw = raw;
  try {
    window.localStorage.setItem(KEY, raw);
  } catch {
    // quota or private mode: memory copy keeps the demo working
  }
  listeners.forEach((l) => l());
}

function parse(raw: string | null): StoreData | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoreData;
  } catch {
    return null;
  }
}

function load(): StoreData {
  const existing = parse(readRaw());
  if (existing) return existing;
  const seeded = buildSeed(Date.now());
  writeRaw(JSON.stringify(seeded));
  return seeded;
}

function save(data: StoreData) {
  writeRaw(JSON.stringify(data));
}

// ---- Imperative API ----

export function getCases(): Case[] {
  return rankCases(load().cases);
}

export function getCase(id: string): Case | undefined {
  return load().cases.find((c) => c.id === id);
}

// Everything the duplicate check needs, read fresh from storage.
export function getSnapshotData(): StoreData {
  return load();
}

export interface NewReport {
  description: string;
  photoName?: string;
  photoThumb?: string;
  fingerprint?: Fingerprint;
  location: Location;
  reporterContact?: string;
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
    fingerprint: input.fingerprint,
    answers: input.answers,
    createdAt: now,
  };
}

function makeCase(
  report: Report,
  result: TriageResult,
  caseId: string,
  now: string,
  verification: Verification,
): Case {
  const label = SPECIES_LABEL[result.species];
  const loc = report.location;
  const match = matchService(result.serviceType, loc);
  return {
    id: caseId,
    animalId: report.animalId,
    reportIds: [report.id],
    species: result.species,
    label,
    urgency: result.urgency,
    confidence: result.confidence,
    parameters: result.parameters,
    summary: result.summary,
    firstAidScriptId: result.firstAidScriptId,
    serviceType: result.serviceType,
    assignedContactId: match.contact.id,
    serviceDistanceKm: match.distanceKm,
    landmark: loc.landmark || (loc.lat !== undefined ? "Shared GPS location" : "Location not given"),
    lat: loc.lat,
    lng: loc.lng,
    photoThumb: report.photoThumb,
    verification,
    needsHumanConfirm: result.confidence < 0.75,
    status: "triaged",
    createdAt: now,
    updatedAt: now,
  };
}

function makeAnimal(result: TriageResult, animalId: string, reportId: string, caseId: string, now: string): Animal {
  return {
    id: animalId,
    species: result.species,
    label: SPECIES_LABEL[result.species],
    identitySignals: [],
    currentLocationType: "street",
    reportIds: [reportId],
    caseIds: [caseId],
    timeline: [
      { at: now, event: "Report received" },
      { at: now, event: `Triaged ${result.urgency}` },
    ],
  };
}

// Creates the Animal, Report and Case together so the org queue shows it at once.
export function addReport(input: NewReport, result: TriageResult): { case: Case; reportId: string } {
  const data = load();
  const now = new Date().toISOString();
  const stamp = Date.now().toString(36);
  const animalId = `a-${stamp}`;
  const reportId = `r-${stamp}`;
  const caseId = `c-${stamp}`;

  const report = makeReport(input, reportId, animalId, now);
  // Silent verification: never blocks the case, never shown to the citizen.
  const verification = verifyReport(report, {
    now: Date.now(),
    reports: data.reports,
    ownReportIds: readMyReportIds(),
    selfId: reportId,
  });
  const c = makeCase(report, result, caseId, now, verification);
  const animal = makeAnimal(result, animalId, reportId, caseId, now);

  save({
    animals: [...data.animals, animal],
    reports: [...data.reports, report],
    cases: [...data.cases, c],
  });
  return { case: c, reportId };
}

// Duplicate found: attach the report to the existing case as an "Additional report" (PRD 9.1).
export function mergeReport(
  caseId: string,
  input: NewReport,
  meta: { distanceM: number; similarity: number },
): { case: Case; reportId: string } | undefined {
  const data = load();
  const target = data.cases.find((c) => c.id === caseId);
  if (!target) return undefined;
  const now = new Date().toISOString();
  const reportId = `r-${Date.now().toString(36)}`;
  const report = makeReport(input, reportId, target.animalId, now);

  const next: Case = {
    ...target,
    reportIds: [...target.reportIds, reportId],
    photoThumb: target.photoThumb ?? report.photoThumb,
    updatedAt: now,
  };
  // The extra report corroborates the first one, so re-score it (a human decision is kept).
  const first = data.reports.find((r) => r.id === target.reportIds[0]);
  if (first) {
    const rescored = verifyReport(first, { now: Date.now(), reports: [...data.reports, report], selfId: first.id });
    next.verification = { ...rescored, decision: target.verification?.decision };
  }
  const events: TimelineEvent[] = [
    { at: now, event: "Additional report received" },
    {
      at: now,
      event: `Merged automatically: ${meta.distanceM.toFixed(1)} m away, photo similarity ${meta.similarity}%`,
      internal: true,
    },
  ];
  save({
    animals: data.animals.map((a) =>
      a.id === target.animalId ? { ...a, reportIds: [...a.reportIds, reportId], timeline: [...a.timeline, ...events] } : a,
    ),
    reports: [...data.reports, report],
    cases: data.cases.map((c) => (c.id === caseId ? next : c)),
  });
  return { case: next, reportId };
}

// Human override (PRD 9.1): split every additional report back out into its own case.
export function undoMerge(caseId: string): void {
  const data = load();
  const target = data.cases.find((c) => c.id === caseId);
  if (!target || target.reportIds.length < 2) return;

  const now = new Date().toISOString();
  const extraIds = target.reportIds.slice(1);
  const reports = [...data.reports];
  const animals = [...data.animals];
  const cases = [...data.cases];
  const base = Date.now().toString(36);

  extraIds.forEach((rid, i) => {
    const ri = reports.findIndex((r) => r.id === rid);
    if (ri < 0) return;
    const r = reports[ri];
    const result = triage({
      description: r.description,
      fileName: r.photoName,
      answers: r.answers,
      location: r.location,
      sos: r.channel === "sos",
    });
    const animalId = `a-${base}${i}`;
    const newCaseId = `c-${base}${i}`;
    const moved: Report = { ...r, animalId };
    reports[ri] = moved;
    animals.push(makeAnimal(result, animalId, rid, newCaseId, now));
    const verification = verifyReport(moved, { now: Date.now(), reports, selfId: rid });
    cases.push(makeCase(moved, result, newCaseId, r.createdAt, verification));
  });

  const ti = animals.findIndex((a) => a.id === target.animalId);
  animals[ti] = {
    ...animals[ti],
    reportIds: animals[ti].reportIds.filter((id) => !extraIds.includes(id)),
    timeline: [...animals[ti].timeline, { at: now, event: "Merge undone by a coordinator", internal: true }],
  };
  const ci = cases.findIndex((c) => c.id === caseId);
  cases[ci] = { ...target, reportIds: [target.reportIds[0]], updatedAt: now };
  save({ animals, reports, cases });
}

export type EventInput = string | { text: string; internal?: boolean };

// Patches a case and appends timeline events (with timestamps) to its animal.
export function updateCase(id: string, patch: Partial<Omit<Case, "id">>, ...events: EventInput[]): Case | undefined {
  const data = load();
  const target = data.cases.find((c) => c.id === id);
  if (!target) return undefined;
  const now = new Date().toISOString();
  const next: Case = { ...target, ...patch, updatedAt: now };
  const added: TimelineEvent[] = events.map((e) =>
    typeof e === "string" ? { at: now, event: e } : { at: now, event: e.text, internal: e.internal },
  );
  const animals = added.length
    ? data.animals.map((a) => (a.id === next.animalId ? { ...a, timeline: [...a.timeline, ...added] } : a))
    : data.animals;
  save({ ...data, animals, cases: data.cases.map((c) => (c.id === id ? next : c)) });
  return next;
}

// Human override of the silent verification (PRD 9.2). Records who decided, when, and why in the timeline.
export function setVerificationDecision(id: string, decision: "genuine" | "fake"): void {
  const c = getCase(id);
  if (!c?.verification) return;
  const by = "Org coordinator"; // one shared access key, so no individual identity yet
  updateCase(
    id,
    { verification: { ...c.verification, decision: { by, decision, at: new Date().toISOString() } } },
    { text: decision === "genuine" ? `Marked genuine by ${by}` : `Flagged as fake by ${by}`, internal: true },
  );
}

// Pipeline steps an org sets by hand (arrived, rescued, closed).
export function setStatus(id: string, status: CaseStatus, event: string): void {
  updateCase(id, { status }, event);
}

export type OrgAction = "accept" | "decline" | "reassign";

// One-tap org actions. Each updates status and appends to the animal's timeline.
export function applyAction(id: string, action: OrgAction): void {
  const c = getCase(id);
  if (!c) return;
  const current = getContact(c.assignedContactId);
  const who = (current && getOrg(current.orgId)?.name) || "the organization";

  if (action === "accept") {
    updateCase(id, { status: "accepted" }, { text: `Accepted by ${who}`, internal: true });
  } else if (action === "decline") {
    updateCase(id, { status: "declined" }, { text: `Declined by ${who}`, internal: true });
  } else {
    const pool = contacts.filter((k) => getOrg(k.orgId)?.type === c.serviceType);
    const at = pool.findIndex((k) => k.id === c.assignedContactId);
    const next = pool[(at + 1) % pool.length];
    const nextName = (next && getOrg(next.orgId)?.name) || "another organization";
    const km =
      next && c.lat !== undefined && c.lng !== undefined
        ? Math.round(distanceKm(c.lat, c.lng, next.lat, next.lng) * 10) / 10
        : undefined;
    updateCase(
      id,
      { status: "reassigned", assignedContactId: next?.id, serviceDistanceKm: km },
      { text: `Reassigned from ${who} to ${nextName}`, internal: true },
    );
  }
}

const URGENCY_RANK: Record<Urgency, number> = { CRITICAL: 0, HIGH: 1, WATCH: 2, LOW: 3 };

export function rankCases(cases: Case[]): Case[] {
  return [...cases].sort(
    (a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.createdAt.localeCompare(b.createdAt),
  );
}

// ---- React hook ----

let cacheRaw: string | null | undefined;
let cacheData: StoreData | null = null;
let pollTimer: ReturnType<typeof setInterval> | undefined;

// Cross-tab sync: the "storage" event plus one shared 2-second poll while anything is subscribed.
// Polling only notifies; components re-render only when the stored data actually changed.
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  if (!pollTimer) pollTimer = setInterval(() => listeners.forEach((l) => l()), POLL_MS);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
    if (listeners.size === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };
}

function getSnapshot(): StoreData | null {
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheData = parse(raw);
  }
  return cacheData;
}

// Returns null on the server and until the store is seeded on the client.
export function useStore(): StoreData | null {
  const data = useSyncExternalStore(subscribe, getSnapshot, () => null);
  useEffect(() => {
    if (!readRaw()) load();
  }, []);
  return data;
}

export function useCases(): Case[] | null {
  const data = useStore();
  return data ? rankCases(data.cases) : null;
}
