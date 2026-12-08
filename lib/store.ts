import { useEffect, useSyncExternalStore } from "react";
import { allContacts, allOrganizations, getContact, getOrg, SERVICE_LABEL } from "./contacts";
import { etaMinutes, VEHICLE_LABEL } from "./dispatch";
import { addNotification, removeNotifications } from "./notifications";
import { buildSeed } from "./mockData";
import { readMyReportIds } from "./myReports";
import { distanceKm, matchService, routeService } from "./routing";
import { startPoint } from "./tracking";
import { pickScript, SPECIES_LABEL, triage, type TriageResult } from "./triage";
import { areaName, speciesFromGroup, urgencyFromScraper, type WebIncident } from "./webSignals";
import { isFlagged, verifyReport } from "./verify";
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
  Volunteer,
} from "./types";
import { isOpen, statusRank } from "./types";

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
export function addReport(
  input: NewReport,
  result: TriageResult,
  opts?: { possibleDuplicate?: { caseId: string; distanceM: number } },
): { case: Case; reportId: string } {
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
  const dupe = opts?.possibleDuplicate;
  if (dupe) {
    // Close to another case but the photo could not be compared: flag it, never auto-merge.
    c.possibleDuplicateOf = dupe;
    animal.timeline.push({
      at: now,
      event: `Possible duplicate of #${dupe.caseId}: ${dupe.distanceM.toFixed(1)} m away, no photo comparison was possible`,
      internal: true,
    });
  }

  save({
    animals: [...data.animals, animal],
    reports: [...data.reports, report],
    cases: [...data.cases, c],
  });
  notifyNewCase(c);
  if (dupe) {
    addNotification({
      audience: "org",
      caseId: c.id,
      type: "possible_duplicate",
      title: `Possible duplicate of #${dupe.caseId}`,
      body: `${dupe.distanceM.toFixed(0)} m from an open case, and the photo could not be compared. Confirm or dismiss.`,
    });
  }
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
  addNotification({
    audience: "citizen",
    caseId,
    type: "merged",
    title: "Report merged",
    body: "This animal is already being handled. Your report was added to the existing case.",
  });
  addNotification({
    audience: "org",
    caseId,
    type: "merged_report",
    title: "Citizen added a report",
    body: `Merged automatically: ${meta.distanceM.toFixed(0)} m away, photo similarity ${meta.similarity}%.`,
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
  const fresh: Case[] = []; // restored cases that never existed on their own, so they need notifications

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
    // A case a coordinator merged keeps its original ids, so its notifications come back with it.
    const animalId = r.mergedFrom?.animalId ?? `a-${base}${i}`;
    const newCaseId = r.mergedFrom?.caseId ?? `c-${base}${i}`;
    const moved: Report = { ...r, animalId, mergedFrom: undefined };
    reports[ri] = moved;
    animals.push(makeAnimal(result, animalId, rid, newCaseId, now));
    const verification = verifyReport(moved, { now: Date.now(), reports, selfId: rid });
    const restored = makeCase(moved, result, newCaseId, r.createdAt, verification);
    cases.push(restored);
    if (!r.mergedFrom) fresh.push(restored);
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
  // The merge no longer applies: drop its notifications, and give auto-merged reports their own.
  removeNotifications((n) => n.caseId === caseId && (n.type === "merged" || n.type === "merged_report"));
  fresh.forEach(notifyNewCase);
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
  notifyTransitions(target, next);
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
  if (decision === "fake") {
    addNotification({
      audience: "org",
      caseId: id,
      type: "flagged",
      title: `Case flagged as fake: ${c.label}`,
      body: `${c.landmark} was flagged by ${by} and hidden from the queue.`,
    });
  }
}

// A coordinator confirms a "possible duplicate": the flagged case is folded into the other one.
export function mergeCaseInto(sourceId: string, targetId: string): void {
  const data = load();
  const s = data.cases.find((c) => c.id === sourceId);
  const t = data.cases.find((c) => c.id === targetId);
  if (!s || !t || s.id === t.id) return;
  const now = new Date().toISOString();
  const moving = new Set(s.reportIds);
  const dist = s.possibleDuplicateOf?.distanceM;
  const events: TimelineEvent[] = [
    { at: now, event: "Additional report received" },
    {
      at: now,
      event: `Merged by a coordinator after review${dist !== undefined ? `: ${dist.toFixed(1)} m away` : ""}, no photo comparison was possible`,
      internal: true,
    },
  ];
  save({
    animals: data.animals
      .filter((a) => a.id !== s.animalId)
      .map((a) =>
        a.id === t.animalId ? { ...a, reportIds: [...a.reportIds, ...s.reportIds], timeline: [...a.timeline, ...events] } : a,
      ),
    reports: data.reports.map((r) =>
      moving.has(r.id) ? { ...r, animalId: t.animalId, mergedFrom: { caseId: s.id, animalId: s.animalId } } : r,
    ),
    cases: data.cases
      .filter((c) => c.id !== sourceId)
      .map((c) =>
        c.id === targetId
          ? { ...c, reportIds: [...c.reportIds, ...s.reportIds], photoThumb: c.photoThumb ?? s.photoThumb, updatedAt: now }
          : c,
      ),
  });
  addNotification({
    audience: "citizen",
    caseId: targetId,
    type: "merged",
    title: "Report merged",
    body: "This animal is already being handled. Your report was added to the existing case.",
  });
  addNotification({
    audience: "org",
    caseId: targetId,
    type: "merged_report",
    title: "Possible duplicate merged",
    body: `${s.label} at ${s.landmark} was merged into this case.`,
  });
}

export function dismissDuplicate(caseId: string): void {
  updateCase(caseId, { possibleDuplicateOf: undefined }, { text: "Not a duplicate (confirmed by a coordinator)", internal: true });
}

// ---- Web signals ----

// Adds a candidate collected from the web (or pasted in) to the queue. It is never trusted on its
// own: low confidence and a "Needs review" label hold it for a person to confirm, and nothing is
// dispatched until then. Returns null when this signal is already in the queue.
export function addWebSignal(incident: WebIncident): Case | null {
  const data = load();
  if (data.cases.some((c) => c.webSignal?.incidentId === incident.id)) return null;
  // The same text is the same signal, even if a pasted copy carries a different timestamp.
  if (data.reports.some((r) => r.channel === "web_signal" && r.description === incident.text)) return null;

  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const published = new Date(Math.min(Date.parse(incident.published_at) || nowMs, nowMs)).toISOString();
  const stamp = `${nowMs.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  const animalId = `a-${stamp}`;
  const reportId = `r-${stamp}`;
  const caseId = `c-${stamp}`;

  const location = {
    lat: incident.geo.lat ?? undefined,
    lng: incident.geo.lon ?? undefined,
    landmark: areaName(incident.geo.area_id),
  };
  const base = triage({ description: incident.text, answers: {}, location });
  const species = base.species === "other" ? speciesFromGroup(incident.species) : base.species;
  const fromScraper = urgencyFromScraper(incident.classification.urgency);
  const urgency = URGENCY_RANK[fromScraper] < URGENCY_RANK[base.urgency] ? fromScraper : base.urgency;
  const terms = [...incident.classification.animal_hits, ...incident.classification.situation_hits]
    .map((h) => h.term)
    .slice(0, 4);
  const parameters = [
    "Web signal, not reported on the scene",
    ...base.parameters,
    ...(terms.length ? [`Matched: ${terms.join(", ")}`] : []),
  ];
  const excerpt = incident.text.replace(/\s+/g, " ").slice(0, 160);
  const result: TriageResult = {
    ...base,
    species,
    urgency,
    confidence: Math.min(base.confidence, 0.6), // below 0.75, so a person confirms it first
    parameters,
    summary: `Web signal from ${incident.source}, ${published.slice(0, 10)}: "${excerpt}"`,
    firstAidScriptId: pickScript(species, urgency, parameters),
    serviceType: routeService(species, urgency, parameters),
  };

  const report = makeReport(
    {
      description: incident.text,
      location,
      answers: {},
      channel: "web_signal",
    },
    reportId,
    animalId,
    now,
  );
  report.createdAt = published;

  const verification: Verification = {
    score: 45,
    label: "Needs review",
    signals: [
      {
        id: "web",
        label: "Web signal",
        points: 0,
        max: 100,
        passed: false,
        reason: `Collected from ${incident.source}, not reported by a person on the scene. A coordinator must confirm it is real.`,
      },
    ],
  };

  const c = makeCase(report, result, caseId, published, verification);
  c.webSignal = {
    incidentId: incident.id,
    source: incident.source,
    publishedAt: published,
    areaId: incident.geo.area_id,
    accuracyM: incident.geo.accuracy_m,
    geoConfidence: incident.geo.geo_confidence,
    language: incident.classification.language,
    route: incident.classification.route,
  };
  const animal = makeAnimal(result, animalId, reportId, caseId, now);
  animal.timeline[0] = { at: now, event: `Web signal collected from ${incident.source}`, internal: true };

  save({
    animals: [...data.animals, animal],
    reports: [...data.reports, report],
    cases: [...data.cases, c],
  });
  addNotification({
    audience: "org",
    caseId,
    type: "new_case",
    title: `Web signal: ${c.label}`,
    body: `${c.landmark}. Collected from the web. Confirm it is real before anyone is sent.`,
  });
  return c;
}

// ---- Allocation: assigning and moving rescuers ----

// Gives a case to a rescuer. Same result as the dispatch ladder accepting.
export function assignRescuer(caseId: string, v: Volunteer): void {
  const c = getCase(caseId);
  if (!c) return;
  const from = c.lat !== undefined && c.lng !== undefined ? startPoint(v.id, v.distanceKm, c.lat, c.lng) : undefined;
  const eta = etaMinutes(v);
  updateCase(
    caseId,
    {
      status: "on_the_way",
      rescuer: { id: v.id, name: v.name, vehicle: v.vehicle, phone: v.phone },
      startLat: from?.lat,
      startLng: from?.lng,
      acceptedAt: new Date().toISOString(),
      etaSeconds: eta * 60,
      etaMinutes: eta,
    },
    `Rescuer assigned: ${v.name}, ETA ${eta} min`,
    "On the way",
  );
}

// Human-approved preemption: the rescuer leaves a lower-priority case for a CRITICAL one.
export function reassignRescuer(fromCaseId: string, toCaseId: string, v: Volunteer): void {
  updateCase(
    fromCaseId,
    {
      status: "triaged",
      rescuer: undefined,
      startLat: undefined,
      startLng: undefined,
      acceptedAt: undefined,
      etaSeconds: undefined,
      etaMinutes: undefined,
    },
    { text: `${v.name} reassigned to a more urgent case (approved by a coordinator)`, internal: true },
    "Your rescuer was sent to a more urgent case. We are finding another.",
  );
  addNotification({
    audience: "citizen",
    caseId: fromCaseId,
    type: "rescuer_reassigned",
    title: "Rescuer reassigned",
    body: "Your rescuer was sent to a more urgent case. We are finding another one for you.",
  });
  assignRescuer(toCaseId, v);
}

// Demo: six reports at once, so allocation under limited resources is visible.
const SURGE = [
  { description: "Dog hit by a car on Hosur Road, bleeding and cannot stand", photo: "dog-surge.jpg", landmark: "Hosur Road, Bommanahalli", lat: 12.91, lng: 77.623 },
  { description: "Cow down on the highway near Electronic City, cannot stand", photo: "cow-surge.jpg", landmark: "Electronic City flyover", lat: 12.848, lng: 77.658 },
  { description: "Kitten alone in a drain in Koramangala, thin and crying", photo: "kitten-surge.jpg", landmark: "5th Block, Koramangala", lat: 12.934, lng: 77.625 },
  { description: "Kite tangled in manja on a terrace in Basavanagudi, injured wing", photo: "kite-surge.jpg", landmark: "Gandhi Bazaar, Basavanagudi", lat: 12.941, lng: 77.574 },
  { description: "Dog limping badly near Indiranagar metro, in traffic", photo: "dog-limp-surge.jpg", landmark: "Indiranagar metro", lat: 12.979, lng: 77.641 },
  { description: "Healthy dog resting near the park in Jayanagar, friendly", photo: "dog-park-surge.jpg", landmark: "Jayanagar 3rd Block park", lat: 12.9255, lng: 77.594 },
];

export function simulateSurge(): number {
  for (const r of SURGE) {
    const location = { lat: r.lat, lng: r.lng, landmark: r.landmark };
    const result = triage({ description: r.description, fileName: r.photo, answers: {}, location });
    addReport({ description: r.description, photoName: r.photo, location, answers: {}, channel: "web" }, result);
  }
  return SURGE.length;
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
    const orgs = allOrganizations();
    const pool = allContacts().filter((k) => {
      const o = orgs.find((x) => x.id === k.orgId);
      return o?.type === c.serviceType && o.verified;
    });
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

// ---- Notifications for case events ----

function notifyNewCase(c: Case) {
  const contact = getContact(c.assignedContactId);
  const org = contact ? getOrg(contact.orgId) : undefined;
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
    title: `Triaged: ${c.urgency}`,
    body: "Follow the first-aid steps while help is arranged.",
  });
  if (org) {
    addNotification({
      audience: "citizen",
      caseId: c.id,
      type: "matched",
      title: `Matched to ${org.name}`,
      body: `${SERVICE_LABEL[c.serviceType]} will be asked to help.`,
    });
  }
  addNotification({
    audience: "org",
    caseId: c.id,
    type: "new_case",
    title: `New ${c.urgency} case: ${c.label}`,
    body: c.landmark,
  });
  if (c.needsHumanConfirm) {
    addNotification(
      {
        audience: "org",
        caseId: c.id,
        type: "needs_confirm",
        title: `Needs confirm: ${c.label}`,
        body: `Confidence ${Math.round(c.confidence * 100)}% is below 75%. A person must confirm before dispatch.`,
      },
      { once: true },
    );
  }
}

function notifyTransitions(prev: Case, next: Case) {
  const r = next.rescuer;
  if (r && prev.rescuer?.id !== r.id) {
    const eta = next.etaMinutes ?? 0;
    addNotification({
      audience: "citizen",
      caseId: next.id,
      type: "rescuer_assigned",
      title: "Rescuer assigned",
      body: `${r.name} is on the way. Vehicle: ${VEHICLE_LABEL[r.vehicle]}. Call: ${r.phone}. ETA ${eta} min.`,
      callPhone: r.phone,
    });
    addNotification({
      audience: "citizen",
      caseId: next.id,
      type: "on_the_way",
      title: "On the way",
      body: `Live ETA ${eta} min. Watch ${r.name} on the map.`,
    });
    addNotification({
      audience: "org",
      caseId: next.id,
      type: "rescuer_accepted",
      title: `${r.name} accepted the case`,
      body: `ETA ${eta} min. ${next.label}, ${next.landmark}.`,
    });
  }
  if (prev.status !== next.status && next.status === "arrived") {
    addNotification({
      audience: "citizen",
      caseId: next.id,
      type: "arrived",
      title: "Rescuer arrived",
      body: `${next.rescuer?.name ?? "Your rescuer"} is at the location.`,
    });
  }
  if (prev.status !== next.status && next.status === "rescued") {
    addNotification({
      audience: "citizen",
      caseId: next.id,
      type: "rescued",
      title: "Animal rescued",
      body: "The animal has been rescued. Thank you for reporting.",
    });
  }
}

// Time-based org alerts. Run on an interval while the org side is open. Each fires once per case.
export function checkOverdueCases(): void {
  const now = Date.now();
  for (const c of load().cases) {
    if (!isOpen(c.status) || isFlagged(c)) continue;
    if (c.urgency === "CRITICAL" && statusRank(c.status) < 3 && now - new Date(c.createdAt).getTime() > 2 * 60_000) {
      addNotification(
        {
          audience: "org",
          caseId: c.id,
          type: "critical_waiting",
          title: `CRITICAL case waiting: ${c.label}`,
          body: `${c.landmark}. No rescuer yet after more than 2 minutes.`,
        },
        { once: true },
      );
    }
    if (c.needsHumanConfirm) {
      addNotification(
        {
          audience: "org",
          caseId: c.id,
          type: "needs_confirm",
          title: `Needs confirm: ${c.label}`,
          body: `Confidence ${Math.round(c.confidence * 100)}% is below 75%. A person must confirm before dispatch.`,
        },
        { once: true },
      );
    }
  }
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
