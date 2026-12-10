import type { AiAssessmentRecord } from "./ai/schemas";
// Core domain types. The Animal is the core entity (PRD 1.2, 34): reports and cases attach to it.
// Four areas use this data: citizens (no login), volunteers, NGOs and the platform admin.

export type Species = "dog" | "cat" | "cow" | "bird" | "snake" | "other";
export type Urgency = "CRITICAL" | "HIGH" | "WATCH" | "LOW";
export type ServiceType =
  | "NGO"
  | "vet_hospital"
  | "wildlife"
  | "municipality"
  | "gaushala"
  | "snake_handler"
  | "police_spca";
export type Channel = "web" | "sos" | "whatsapp" | "call" | "missed-call";

// ---- Case lifecycle ----
// submitted -> verified | under_review -> offered -> accepted (by an NGO) -> volunteer_assigned
// -> on_the_way -> arrived -> rescued -> closed
// Branches: unaccepted (rejected by all NGOs, admin handles it), flagged_fake, merged.
export const LIFECYCLE = [
  "submitted",
  "under_review",
  "verified",
  "offered",
  "accepted",
  "volunteer_assigned",
  "on_the_way",
  "arrived",
  "rescued",
  "closed",
] as const;

export type CaseStatus = (typeof LIFECYCLE)[number] | "unaccepted" | "flagged_fake" | "merged";

export const STATUS_LABEL: Record<CaseStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  verified: "Verified",
  offered: "Offered to organizations",
  accepted: "Accepted by organization",
  volunteer_assigned: "Volunteer assigned",
  on_the_way: "On the way",
  arrived: "Arrived",
  rescued: "Rescued",
  closed: "Closed",
  unaccepted: "Unaccepted",
  flagged_fake: "Flagged as fake",
  merged: "Merged",
};

// Position in the lifecycle. Branch states are -1 (not on the main path) except unaccepted,
// which sits at "offered".
export function statusRank(s: CaseStatus): number {
  switch (s) {
    case "submitted":
      return 0;
    case "under_review":
    case "verified":
      return 1;
    case "offered":
    case "unaccepted":
      return 2;
    case "accepted":
      return 3;
    case "volunteer_assigned":
      return 4;
    case "on_the_way":
      return 5;
    case "arrived":
      return 6;
    case "rescued":
      return 7;
    case "closed":
      return 8;
    default:
      return -1;
  }
}

export function isOpen(s: CaseStatus): boolean {
  return s !== "rescued" && s !== "closed" && s !== "flagged_fake" && s !== "merged";
}

// A volunteer is out on this case (assigned, on the way, or on site).
export function isActiveRescue(s: CaseStatus): boolean {
  const r = statusRank(s);
  return r >= 4 && r <= 6;
}

// What a citizen sees: simplified steps, never the internal lifecycle.
export const CITIZEN_STEPS = [
  "Received",
  "Checked",
  "Help found",
  "Volunteer assigned",
  "On the way",
  "Arrived",
  "Rescued",
] as const;

export function citizenRank(s: CaseStatus): number {
  switch (s) {
    case "submitted":
      return 0;
    case "under_review":
    case "verified":
    case "offered":
    case "unaccepted":
    case "flagged_fake":
    case "merged":
      return 1;
    case "accepted":
      return 2;
    case "volunteer_assigned":
      return 3;
    case "on_the_way":
      return 4;
    case "arrived":
      return 5;
    default:
      return 6; // rescued, closed
  }
}

export function citizenLabel(s: CaseStatus): string {
  if (s === "flagged_fake" || s === "merged") return "Checked";
  return CITIZEN_STEPS[citizenRank(s)];
}

export interface Location {
  lat?: number;
  lng?: number;
  landmark: string;
}

export interface TimelineEvent {
  at: string; // ISO timestamp
  event: string;
  by?: string; // who did it: "System", "Reporter", an NGO, a volunteer, "Admin"
  internal?: boolean; // hidden from the citizen tracker
}

export interface Fingerprint {
  hash: string; // 16x16 dHash, 256 bits as 64 hex chars
  hist: number[]; // coarse 4x4x4 colour histogram, 64 bins scaled to 0-255
}

export interface Animal {
  id: string;
  species: Species;
  label: string; // e.g. "Dog (adult, street)"
  identitySignals: string[]; // coat marks, collar, ear notch (PRD 34)
  currentLocationType: "street" | "shelter" | "foster" | "clinic" | "adopted";
  reportIds: string[];
  caseIds: string[];
  timeline: TimelineEvent[];
}

export interface Report {
  id: string;
  animalId: string;
  channel: Channel;
  description: string;
  photoName?: string;
  photoThumb?: string; // small data URL, keeps localStorage light
  location: Location;
  reporterContact?: string; // only if the reporter chose to share it
  reporterName?: string; // optional, shared only the same way
  aiPhotoMatches?: boolean; // the AI's view of whether the photo matches the description
  fingerprint?: Fingerprint; // photo fingerprint for duplicate detection
  // Set when a coordinator merged this report's own case into another. Lets "Undo merge" restore it.
  mergedFrom?: { caseId: string; animalId: string };
  answers: Record<string, string>;
  createdAt: string; // ISO
}

export type VerificationLabel = "Verified" | "Needs review" | "Suspicious";

export interface VerifySignal {
  id: string;
  label: string;
  points: number; // earned
  max: number;
  passed: boolean;
  reason: string;
}

// Silent score (PRD 5.4). Never shown to the citizen. An admin can override it (PRD 9.2).
export interface Verification {
  score: number; // 0-100
  label: VerificationLabel;
  signals: VerifySignal[];
  decision?: { by: string; decision: "genuine" | "fake"; at: string };
}

export type Vehicle = "car" | "two-wheeler" | "pickup" | "none";

// An offer of a case to one NGO. Several can be pending at once for CRITICAL cases.
export interface Offer {
  id: string;
  orgId: string;
  offeredAt: string;
  expiresAt: string;
  state: "pending" | "accepted" | "rejected" | "passed" | "timeout" | "cancelled";
  radiusKm: number;
  distanceKm?: number;
  reason?: string; // why it was rejected, passed or cancelled
  decidedAt?: string;
  manual?: boolean; // routed by an admin
  passedFrom?: string; // org that passed it on
  rank?: number; // position in the AI-assisted ranking when it was sent
  score?: number; // final score 0-100
  why?: string; // one-line reason for the rank (AI-suggested)
  seenAt?: string; // the organization opened the offer
  wave?: number; // which release wave sent it
}

// ---- Automatic dispatch (lib/autoDispatch.ts) ----
export type FactorKey = "distance" | "capability" | "availability" | "volunteers" | "reviews" | "past";
export type Factors = Record<FactorKey, number>; // each 0-100
export type Weights = Record<FactorKey, number>; // integers summing to 100

export interface RankedOrg {
  orgId: string;
  rank: number; // 1 is best
  score: number; // sum(weight x factor) / 100
  factors: Factors;
  km: number;
  why?: string; // per-organization reason from the ranking step
  sentWave?: number; // set once an offer was sent
}

export interface Dispatch {
  phase: "ranking" | "active" | "exhausted";
  paused?: boolean; // an admin paused dispatch: no new offers until resumed
  exhaustedReason?: string; // set with phase "exhausted"
  radiusKm: number;
  rankToken: string; // identifies the ranking request in flight, so only one result is applied
  rankStartedAt: string;
  weights?: Weights;
  profile?: string; // named weight profile (lib/dispatchConfig), so a ranking can be replayed and explained
  weightsSource?: "ai" | "default";
  rationale?: string;
  ranked: RankedOrg[]; // the current round, best first
  wave: number; // release waves already sent in this round
  nextWaveAt?: string; // ISO, when the next wave is due
  round: number; // 1 for the first radius, up by one for each widening
  filtered: { orgId: string; reason: string; radiusKm: number }[]; // hard-filter reasons, for the admin
  overridden?: boolean;
}

export interface Rescuer {
  id: string; // volunteer id
  name: string;
  vehicle: Vehicle;
  phone: string; // obviously fake demo number
}

export interface Case {
  id: string;
  animalId: string;
  reportIds: string[];
  species: Species;
  label: string;
  urgency: Urgency;
  confidence: number; // 0-1
  parameters: string[]; // facts that drove the ranking
  summary: string; // facts only, never a diagnosis
  firstAidScriptId: string;
  serviceType: ServiceType; // the kind of NGO this case suits best
  landmark: string;
  lat?: number;
  lng?: number;
  photoThumb?: string;
  verification?: Verification;
  // A case within 20 m whose photo could not be compared. An admin confirms or dismisses it.
  possibleDuplicateOf?: { caseId: string; distanceM: number };
  needsHumanConfirm: boolean; // Tier 2 when confidence is below 0.75, or the AI is unsure
  aiUnavailable?: boolean; // the AI was switched on but the call failed (the case says "AI unavailable")
  photoUnchecked?: boolean; // a photo came in but the AI never checked that it shows an animal
  // Server only: who may follow this case without a login (each reporter's device and tracking token).
  // Stripped before anything is sent to a browser, except the caller's own token.
  access?: { deviceId?: string; token: string; reportId?: string }[];
  ai?: AiAssessmentRecord; // advisory Gemini assessment; staff only, never shown to the citizen
  status: CaseStatus;
  offers: Offer[];
  offerRadiusKm?: number; // current search radius
  dispatch?: Dispatch; // the automatic dispatch state (lib/autoDispatch.ts)
  acceptedByOrgId?: string;
  rescuer?: Rescuer; // the volunteer assigned by the NGO
  volunteerResponse?: "pending" | "accepted"; // has the volunteer accepted the task?
  startLat?: number; // where the volunteer set off from
  startLng?: number;
  acceptedAt?: string; // ISO, when the volunteer set off (live tracking starts)
  etaSeconds?: number; // real ETA; the demo marker travels it in 60 seconds
  etaMinutes?: number;
  outcome?: "rescued" | "handed_to_vet";
  createdAt: string;
  updatedAt: string;
}

// One kind of organization account. Hospitals, veterinarians (a clinic or an individual vet) and NGOs share
// the same dashboard, login, offers and volunteers.
export type OrgKind = "hospital" | "veterinarian" | "ngo";

export const ORG_KIND_LABEL: Record<OrgKind, string> = {
  hospital: "Hospital",
  veterinarian: "Veterinarian",
  ngo: "NGO",
};
export const ORG_KINDS: OrgKind[] = ["hospital", "veterinarian", "ngo"];

export interface Org {
  id: string;
  name: string;
  type: OrgKind;
  registrationNumber: string;
  contactPerson: string;
  phone: string; // obviously fake
  email: string;
  address: string;
  serviceArea: string;
  lat: number;
  lng: number;
  species: string[];
  kennels: { total: number; used: number };
  open24x7: boolean;
  emergency?: boolean; // hospitals and veterinarians: emergency services offered
  listingId?: string; // the imported directory listing this organization claimed
  demoAccess?: boolean; // a demo login, not an active partner
  onDuty?: boolean; // missing means on duty; off-duty organizations get no offers
  rating?: { count: number; mean: number }; // review count and mean (1-5), used by the ranking
  test?: boolean; // a labelled test organization
  salt: string;
  passwordHash: string;
  verified: boolean; // false until an admin approves ("Pending verification")
  createdAt: string;
}

// A volunteer belongs to one organization. The PIN is hashed, never stored in plain text.
export interface VolunteerRec {
  id: string;
  orgId: string;
  name: string;
  phone: string;
  area: string;
  lat: number;
  lng: number;
  skills: string[]; // first aid, capture, driving, fostering, medical
  animals: string[]; // species they can handle
  vehicle: "none" | "bike" | "car" | "van";
  days: string[];
  from: string;
  to: string;
  languages: string[];
  onShift: boolean;
  approval?: "pending" | "approved"; // missing means approved; new sign-ups wait for the organization
  reliability: number; // 0-1, PRIVATE: used for matching only, never shown (PRD 8.2)
  salt: string;
  pinHash: string;
  createdAt: string;
}

// The view the allocator works with.
export interface Volunteer {
  id: string;
  orgId: string;
  name: string;
  skills: string[]; // species names plus "general"
  vehicle: Vehicle;
  onShift: boolean;
  reliability: number;
  lat: number;
  lng: number;
  phone: string;
}

// Public-service directory entries (municipality, police, helplines) shown on /help.
export interface Contact {
  id: string;
  name: string;
  role: string;
  type: ServiceType;
  phone: string;
  area: string;
  hours: string;
  services: string[];
  lat: number;
  lng: number;
}

export interface StoreData {
  animals: Animal[];
  reports: Report[];
  cases: Case[];
  orgs: Org[];
  volunteers: VolunteerRec[];
}
