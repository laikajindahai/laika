import "server-only";
import type { Message } from "@/lib/messages";
import type { Notification } from "@/lib/notifications";
import type { Animal, Case, Org, Report, StoreData, VolunteerRec } from "@/lib/types";

// What each role is allowed to receive. The browser only ever gets the output of these functions, never
// the raw documents. Anything not listed for a role is not sent.

export type Viewer =
  | { role: "citizen"; deviceId?: string; tokens: string[] }
  | { role: "org"; sub: string }
  | { role: "volunteer"; sub: string }
  | { role: "admin" }
  | { role: "guest" }; // a staff login or register page with no session: public organization names only

export interface Docs {
  store: StoreData;
  notifications: Notification[];
  messages: Message[];
  settings: unknown[];
  listingHidden: string[];
}

const noSecrets = (o: Org): Org => ({ ...o, salt: "", passwordHash: "" });
const noPin = (v: VolunteerRec): VolunteerRec => ({ ...v, salt: "", pinHash: "" });
const noAccess = (c: Case): Case => {
  const { access, ...rest } = c;
  void access;
  return rest;
};

// A citizen's view of a case: status and what they need to follow it. Never the urgency, the AI
// assessment, the verification score, other reporters or the dispatch internals.
function citizenCase(c: Case, own: Case["access"]): Case {
  return {
    id: c.id,
    animalId: c.animalId,
    reportIds: (own ?? []).map((a) => a.reportId).filter((x): x is string => Boolean(x)),
    species: c.species,
    label: c.label,
    urgency: "LOW",
    confidence: 0,
    parameters: [],
    summary: "",
    firstAidScriptId: c.firstAidScriptId,
    serviceType: c.serviceType,
    landmark: c.landmark,
    lat: c.lat,
    lng: c.lng,
    photoThumb: c.photoThumb,
    needsHumanConfirm: false,
    status: c.status,
    offers: [],
    acceptedByOrgId: c.acceptedByOrgId,
    rescuer: c.volunteerResponse === "accepted" ? c.rescuer : undefined,
    volunteerResponse: c.volunteerResponse,
    startLat: c.startLat,
    startLng: c.startLng,
    acceptedAt: c.acceptedAt,
    etaSeconds: c.etaSeconds,
    etaMinutes: c.etaMinutes,
    outcome: c.outcome,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    access: (own ?? []).map((a) => ({ token: a.token, reportId: a.reportId })),
  };
}

function publicOrg(o: Org, withPhone: boolean): Org {
  return {
    id: o.id,
    name: o.name,
    type: o.type,
    registrationNumber: "",
    contactPerson: "",
    phone: withPhone ? o.phone : "",
    email: "",
    address: "",
    serviceArea: o.serviceArea,
    lat: o.lat,
    lng: o.lng,
    species: o.species,
    kennels: { total: 0, used: 0 },
    open24x7: o.open24x7,
    emergency: o.emergency,
    listingId: o.listingId,
    demoAccess: o.demoAccess,
    onDuty: o.onDuty,
    test: o.test,
    salt: "",
    passwordHash: "",
    verified: o.verified,
    createdAt: o.createdAt,
  };
}

const publicTimeline = (a: Animal): Animal => ({ ...a, timeline: a.timeline.filter((t) => !t.internal) });

function withoutContact(r: Report): Report {
  const { reporterContact, reporterName, ...rest } = r;
  void reporterContact;
  void reporterName;
  return rest;
}

export function project(docs: Docs, v: Viewer): Record<string, unknown> {
  const d = docs.store;
  const settings = docs.settings;
  const listingHidden = docs.listingHidden;

  if (v.role === "guest") {
    return {
      "pawalert:v4": { cases: [], reports: [], animals: [], orgs: d.orgs.map((o) => publicOrg(o, false)), volunteers: [] },
      notifications: [],
      messages: [],
      platformSettings: settings,
      listingHidden,
    };
  }

  if (v.role === "admin") {
    return {
      "pawalert:v4": { ...d, cases: d.cases.map(noAccess), orgs: d.orgs.map(noSecrets), volunteers: d.volunteers.map(noPin) },
      notifications: docs.notifications.filter((n) => n.audience === "admin"),
      messages: docs.messages,
      platformSettings: settings,
      listingHidden,
    };
  }

  if (v.role === "citizen") {
    const owns = (a: { deviceId?: string; token: string }) => (v.deviceId !== undefined && a.deviceId === v.deviceId) || v.tokens.includes(a.token);
    const mine = d.cases.filter((c) => (c.access ?? []).some(owns));
    const cases = mine.map((c) => citizenCase(c, (c.access ?? []).filter(owns)));
    const ids = new Set(cases.map((c) => c.id));
    const reportIds = new Set(cases.flatMap((c) => c.reportIds));
    const orgIds = new Set(cases.map((c) => c.acceptedByOrgId).filter(Boolean));
    return {
      "pawalert:v4": {
        cases,
        reports: d.reports
          .filter((r) => reportIds.has(r.id))
          .map((r) => ({ id: r.id, animalId: r.animalId, channel: r.channel, description: "", photoThumb: r.photoThumb, location: { landmark: r.location.landmark }, answers: {}, createdAt: r.createdAt })),
        animals: d.animals.filter((a) => a.caseIds.some((id) => ids.has(id))).map((a) => ({ ...publicTimeline(a), identitySignals: [], reportIds: [], caseIds: a.caseIds.filter((id) => ids.has(id)) })),
        orgs: d.orgs.filter((o) => orgIds.has(o.id)).map((o) => publicOrg(o, true)),
        volunteers: [],
      },
      notifications: docs.notifications.filter((n) => n.audience === "citizen" && ids.has(n.caseId)),
      messages: docs.messages.filter((m) => ids.has(m.caseId)),
      platformSettings: settings,
      listingHidden,
    };
  }

  if (v.role === "org") {
    const cases = d.cases.filter((c) => c.acceptedByOrgId === v.sub || c.offers.some((o) => o.orgId === v.sub)).map(noAccess);
    const ids = new Set(cases.map((c) => c.id));
    const accepted = new Set(cases.filter((c) => c.acceptedByOrgId === v.sub).map((c) => c.id));
    const reportCase = new Map<string, string>();
    for (const c of cases) for (const r of c.reportIds) reportCase.set(r, c.id);
    return {
      "pawalert:v4": {
        cases,
        // The reporter's contact (if they shared it) only once this organization has the case.
        reports: d.reports.filter((r) => reportCase.has(r.id)).map((r) => (accepted.has(reportCase.get(r.id) as string) ? r : withoutContact(r))),
        animals: d.animals.filter((a) => a.caseIds.some((id) => ids.has(id))),
        orgs: d.orgs.filter((o) => o.id === v.sub || o.verified).map((o) => (o.id === v.sub ? noSecrets(o) : publicOrg(o, false))),
        volunteers: d.volunteers.filter((x) => x.orgId === v.sub).map(noPin),
      },
      notifications: docs.notifications.filter((n) => n.audience === "ngo" && n.recipientId === v.sub),
      messages: docs.messages.filter((m) => accepted.has(m.caseId)),
      platformSettings: settings,
      listingHidden,
    };
  }

  // Volunteer: their own record, their organization, and the cases they are assigned to.
  const me = d.volunteers.find((x) => x.id === v.sub);
  const cases = d.cases.filter((c) => c.rescuer?.id === v.sub).map(noAccess);
  const ids = new Set(cases.map((c) => c.id));
  const accepted = new Set(cases.filter((c) => c.volunteerResponse === "accepted").map((c) => c.id));
  const reportCase = new Map<string, string>();
  for (const c of cases) for (const r of c.reportIds) reportCase.set(r, c.id);
  return {
    "pawalert:v4": {
      cases,
      reports: d.reports.filter((r) => reportCase.has(r.id)).map((r) => (accepted.has(reportCase.get(r.id) as string) ? r : withoutContact(r))),
      animals: d.animals.filter((a) => a.caseIds.some((id) => ids.has(id))),
      orgs: d.orgs.filter((o) => o.id === me?.orgId || cases.some((c) => c.acceptedByOrgId === o.id)).map((o) => publicOrg(o, true)),
      volunteers: me ? [noPin(me)] : [],
    },
    notifications: docs.notifications.filter((n) => n.audience === "volunteer" && n.recipientId === v.sub),
    messages: docs.messages.filter((m) => ids.has(m.caseId)),
    platformSettings: settings,
    listingHidden,
  };
}
