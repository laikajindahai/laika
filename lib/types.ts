// Core domain types. The Animal is the core entity (PRD 1.2, 34): reports and cases attach to it.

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
export type Channel = "web" | "sos" | "whatsapp" | "call" | "missed-call" | "web_signal";
// Citizen-facing pipeline, in order. The org-side states (dispatching, accepted, declined,
// reassigned) sit between "triaged" and "request_sent" and count as "triaged" for the citizen.
export const PIPELINE = [
  "received",
  "triaged",
  "request_sent",
  "rescuer_assigned",
  "on_the_way",
  "arrived",
  "rescued",
  "closed",
] as const;

export type CaseStatus = (typeof PIPELINE)[number] | "dispatching" | "accepted" | "declined" | "reassigned";

export const STATUS_LABEL: Record<CaseStatus, string> = {
  received: "Received",
  triaged: "Triaged",
  dispatching: "Ladder running",
  accepted: "Accepted",
  declined: "Declined",
  reassigned: "Reassigned",
  request_sent: "Request sent",
  rescuer_assigned: "Rescuer assigned",
  on_the_way: "On the way",
  arrived: "Arrived",
  rescued: "Rescued",
  closed: "Closed",
};

export const PIPELINE_LABEL = ["Received", "Triaged", "Request sent", "Rescuer assigned", "On the way", "Arrived", "Rescued", "Closed"];

// Position of a status in the pipeline (org-side states count as "triaged").
export function statusRank(s: CaseStatus): number {
  const i = (PIPELINE as readonly string[]).indexOf(s);
  return i >= 0 ? i : 1;
}

export function isOpen(s: CaseStatus): boolean {
  return s !== "rescued" && s !== "closed" && s !== "declined";
}

export interface Location {
  lat?: number;
  lng?: number;
  landmark: string;
}

export interface TimelineEvent {
  at: string; // ISO timestamp
  event: string;
  internal?: boolean; // org-only detail, hidden from the citizen tracker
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

// Silent score (PRD 5.4). Never shown to the citizen. A coordinator can override it (PRD 9.2).
export interface Verification {
  score: number; // 0-100
  label: VerificationLabel;
  signals: VerifySignal[];
  decision?: { by: string; decision: "genuine" | "fake"; at: string };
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
  serviceType: ServiceType;
  assignedContactId?: string; // matched service contact
  serviceDistanceKm?: number;
  landmark: string;
  lat?: number;
  lng?: number;
  photoThumb?: string;
  verification?: Verification;
  // A case within 20 m whose photo could not be compared. A coordinator confirms or dismisses it.
  possibleDuplicateOf?: { caseId: string; distanceM: number };
  // Set when the case was collected from the web (or pasted in), not reported by a person on the scene.
  webSignal?: {
    incidentId: string;
    source: string;
    publishedAt: string;
    areaId: string | null;
    accuracyM: number | null;
    geoConfidence: number;
    language: string;
    route: string;
  };
  needsHumanConfirm: boolean; // Tier 2 when confidence is below 0.75
  status: CaseStatus;
  requestSentAt?: string; // set when the generated request is sent (simulated)
  rescuer?: Rescuer;
  startLat?: number; // where the rescuer set off from
  startLng?: number;
  acceptedAt?: string; // ISO, when the rescuer accepted
  etaSeconds?: number; // real ETA; the demo marker travels it in 60 seconds
  etaMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Rescuer {
  id: string;
  name: string;
  vehicle: Vehicle;
  phone: string; // obviously fake demo number
}

export interface Organization {
  id: string;
  name: string;
  type: ServiceType;
  area: string;
  verified: boolean;
}

export interface Contact {
  id: string;
  orgId: string;
  name: string;
  role: string;
  phone: string; // fictional demo numbers
  areas: string[]; // lowercase keywords, fallback when there is no GPS
  hours: string;
  services: string[];
  lat: number;
  lng: number;
  available24x7: boolean;
}

export type Vehicle = "car" | "two-wheeler" | "pickup" | "none";

export interface Volunteer {
  id: string;
  name: string;
  skills: string[]; // species names, "general", "large_animal"
  vehicle: Vehicle;
  onShift: boolean;
  reliability: number; // 0-1, PRIVATE: used for matching only, never shown (PRD 8.2)
  distanceKm: number; // from the demo case area
  phone: string; // obviously fake demo number
}

export interface StoreData {
  animals: Animal[];
  reports: Report[];
  cases: Case[];
}
