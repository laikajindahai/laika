import "server-only";
import type { Notification } from "@/lib/notifications";
import type { Org, StoreData } from "@/lib/types";
import type { Viewer } from "./project";

// Who may run which action, checked on the server against the server's own data before the action runs.
// A guard returns the arguments to use (it may overwrite ones that must come from the session) or null
// to refuse. The admin may run every action. Anything not listed here is refused for everyone else.

type Args = unknown[];
interface GuardCtx {
  v: Viewer;
  data: StoreData;
  notifications: Notification[];
}
type Guard = (args: Args, g: GuardCtx) => Args | null;

const str = (x: unknown): string => (typeof x === "string" ? x : "");

function citizenOwns(g: GuardCtx, caseId: string): boolean {
  if (g.v.role !== "citizen") return false;
  const v = g.v;
  const c = g.data.cases.find((x) => x.id === caseId);
  return Boolean(c?.access?.some((a) => (v.deviceId !== undefined && a.deviceId === v.deviceId) || v.tokens.includes(a.token)));
}

const orgId = (g: GuardCtx) => (g.v.role === "org" ? g.v.sub : "");
const volId = (g: GuardCtx) => (g.v.role === "volunteer" ? g.v.sub : "");
const caseOf = (g: GuardCtx, id: unknown) => g.data.cases.find((c) => c.id === str(id));
const volOf = (g: GuardCtx, id: unknown) => g.data.volunteers.find((x) => x.id === str(id));
const orgName = (g: GuardCtx) => g.data.orgs.find((o) => o.id === orgId(g))?.name ?? "Organization";

// An organization may change these fields of its own profile, nothing else (not verification, not demo flags).
const ORG_EDITABLE: (keyof Org)[] = ["name", "contactPerson", "phone", "address", "serviceArea", "lat", "lng", "species", "kennels", "open24x7", "emergency", "onDuty"];

function notificationVisible(n: Notification | undefined, g: GuardCtx): boolean {
  if (!n) return false;
  if (g.v.role === "citizen") return n.audience === "citizen" && citizenOwns(g, n.caseId);
  if (g.v.role === "org") return n.audience === "ngo" && n.recipientId === g.v.sub;
  if (g.v.role === "volunteer") return n.audience === "volunteer" && n.recipientId === g.v.sub;
  return g.v.role === "admin" && n.audience === "admin";
}

const ORG: Record<string, Guard> = {
  acceptOffer: (a, g) => (str(a[1]) === orgId(g) ? a : null),
  rejectOffer: (a, g) => (str(a[1]) === orgId(g) ? a : null),
  passOffer: (a, g) => (str(a[1]) === orgId(g) && g.data.orgs.some((o) => o.id === str(a[2]) && o.verified) ? a : null),
  markOfferSeen: (a, g) => (str(a[1]) === orgId(g) ? a : null),
  assignVolunteer: (a, g) => (caseOf(g, a[0])?.acceptedByOrgId === orgId(g) && volOf(g, a[1])?.orgId === orgId(g) ? [a[0], a[1], orgName(g)] : null),
  unassignVolunteer: (a, g) => (caseOf(g, a[0])?.acceptedByOrgId === orgId(g) ? [a[0], orgName(g)] : null),
  reassignVolunteer: (a, g) =>
    caseOf(g, a[0])?.acceptedByOrgId === orgId(g) && caseOf(g, a[1])?.acceptedByOrgId === orgId(g) && volOf(g, a[2])?.orgId === orgId(g) ? [a[0], a[1], a[2], orgName(g)] : null,
  closeCase: (a, g) => (caseOf(g, a[0])?.acceptedByOrgId === orgId(g) ? [a[0], orgName(g)] : null),
  updateOrg: (a, g) => {
    if (str(a[0]) !== orgId(g) || typeof a[1] !== "object" || a[1] === null) return null;
    const patch: Record<string, unknown> = {};
    for (const k of ORG_EDITABLE) if (k in (a[1] as object)) patch[k] = (a[1] as Record<string, unknown>)[k];
    return [a[0], patch];
  },
  decideVolunteer: (a, g) => (volOf(g, a[0])?.orgId === orgId(g) ? a : null),
  setVolunteerOnShift: (a, g) => (volOf(g, a[0])?.orgId === orgId(g) ? a : null),
};

const VOLUNTEER: Record<string, Guard> = {
  volunteerRespond: (a, g) => (str(a[1]) === volId(g) ? a : null),
  volunteerAdvance: (a, g) => (str(a[1]) === volId(g) ? a : null),
  setVolunteerOnShift: (a, g) => (str(a[0]) === volId(g) ? a : null),
  sendMessage: (a, g) => (caseOf(g, a[0])?.rescuer?.id === volId(g) ? [a[0], "volunteer", volOf(g, volId(g))?.name ?? "Volunteer", a[3]] : null),
};

const CITIZEN: Record<string, Guard> = {
  fileReport: (a) => a,
  sendMessage: (a, g) => (citizenOwns(g, str(a[0])) ? [a[0], "citizen", "Reporter", a[3]] : null),
};

// Notifications: anyone may mark their own as read. "Mark all read" always uses the caller's own scope.
const NOTIFY: Record<string, Guard> = {
  markRead: (a, g) => (notificationVisible(g.notifications.find((n) => n.id === str(a[0])), g) ? a : null),
  markAllRead: (_a, g) => {
    if (g.v.role === "citizen") {
      const v = g.v;
      const own = g.data.cases.filter((c) => c.access?.some((x) => (v.deviceId !== undefined && x.deviceId === v.deviceId) || v.tokens.includes(x.token))).map((c) => c.id);
      return ["citizen", own];
    }
    if (g.v.role === "org") return ["ngo", [g.v.sub]];
    if (g.v.role === "volunteer") return ["volunteer", [g.v.sub]];
    return ["admin", undefined];
  },
};

// Public sign-up: anyone may ask. The action itself hashes the secret and starts the account unverified.
const PUBLIC = new Set(["registerOrg", "registerVolunteer"]);

export function guard(name: string, args: Args, g: GuardCtx): Args | null {
  if (PUBLIC.has(name)) return args;
  if (g.v.role === "guest") return null;
  if (NOTIFY[name]) return NOTIFY[name](args, g);
  if (g.v.role === "admin") return name === "fileReport" ? null : args;
  const table = g.v.role === "org" ? ORG : g.v.role === "volunteer" ? VOLUNTEER : CITIZEN;
  const fn = table[name];
  return fn ? fn(args, g) : null;
}
