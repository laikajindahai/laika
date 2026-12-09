import { metresBetween } from "./duplicates";
import { detectSpecies } from "./triage";
import type { Case, Report, Verification, VerificationLabel, VerifySignal } from "./types";

// Silent verification (PRD 5.4, 9.2). A score from 0 to 100, with a reason for every signal.
// It never blocks an urgent case from reaching the reporter's first-aid guidance, and the
// citizen never sees the score or the label.

const HOUR = 3_600_000;
const BENGALURU = { latMin: 12.7, latMax: 13.2, lngMin: 77.3, lngMax: 77.9 };
const INJURY = /\b(injur\w*|bleed\w*|blood|wound\w*|limp\w*|hurt|hit|broken|fracture\w*|sick|weak|thin|trapped|stuck|tangled|poison\w*|bite|bitten|accident|collision|khoon|ghayal|chot|raktha)\b|खून|घायल|चोट|ರಕ್ತ|ಗಾಯ/i;

export interface VerifyInput {
  description: string;
  photoName?: string;
  photoThumb?: string;
  aiPhotoMatches?: boolean; // set when the AI looked at the photo
  location: { lat?: number; lng?: number };
}

export interface VerifyContext {
  now: number; // ms
  reports: Report[]; // every other report in the store
  ownReportIds?: string[]; // this device's earlier reports, when known
  selfId?: string; // the report being scored, so it never corroborates itself
}

function signal(id: string, label: string, max: number, passed: boolean, yes: string, no: string): VerifySignal {
  return { id, label, max, passed, points: passed ? max : 0, reason: passed ? yes : no };
}

export function labelFor(score: number): VerificationLabel {
  return score >= 70 ? "Verified" : score >= 40 ? "Needs review" : "Suspicious";
}

export function verifyReport(r: VerifyInput, ctx: VerifyContext): Verification {
  const { lat, lng } = r.location;
  const hasGps = lat !== undefined && lng !== undefined;
  const hasPhoto = Boolean(r.photoName || r.photoThumb);
  const words = r.description.trim().split(/\s+/).filter(Boolean).length;
  const specific =
    words >= 6 && (detectSpecies(r.description) !== "other" || INJURY.test(r.description));
  const others = ctx.reports.filter((x) => x.id !== ctx.selfId);

  const ownRecent = ctx.ownReportIds
    ? others.filter((x) => ctx.ownReportIds!.includes(x.id) && ctx.now - new Date(x.createdAt).getTime() <= HOUR).length
    : 0;

  const corroborated =
    hasGps &&
    others.some(
      (x) =>
        x.location.lat !== undefined &&
        x.location.lng !== undefined &&
        ctx.now - new Date(x.createdAt).getTime() <= 2 * HOUR &&
        metresBetween(lat!, lng!, x.location.lat, x.location.lng) <= 200,
    );

  const inCity =
    hasGps && lat! >= BENGALURU.latMin && lat! <= BENGALURU.latMax && lng! >= BENGALURU.lngMin && lng! <= BENGALURU.lngMax;
  const photoMatches = hasPhoto && (r.aiPhotoMatches ?? detectSpecies(r.description, r.photoName) !== "other");

  const signals: VerifySignal[] = [
    signal("photo", "Photo present", 25, hasPhoto, "A photo was attached.", "No photo was attached."),
    signal(
      "location",
      "Location plausible",
      20,
      inCity,
      "GPS is inside the Bengaluru area.",
      hasGps ? "GPS is outside the Bengaluru area." : "No GPS location was shared.",
    ),
    signal(
      "description",
      "Description specific",
      20,
      specific,
      "At least 6 words, and it names an animal or an injury.",
      words < 6 ? `Only ${words} word${words === 1 ? "" : "s"}, needs at least 6.` : "It names no animal or injury.",
    ),
    signal(
      "spam",
      "Not duplicate spam",
      15,
      ownRecent < 3,
      "Fewer than 3 earlier reports from this device in the last hour.",
      `${ownRecent} earlier reports from this device in the last hour.`,
    ),
    signal(
      "photo_match",
      "Photo matches description",
      10,
      photoMatches,
      r.aiPhotoMatches !== undefined ? "The AI sees an animal that fits the description." : "An animal keyword appears in the filename or the text.",
      hasPhoto
        ? r.aiPhotoMatches !== undefined
          ? "The AI does not see a matching animal in the photo."
          : "No animal keyword in the filename or the text."
        : "No photo to compare.",
    ),
    signal(
      "corroboration",
      "Nearby corroboration",
      10,
      corroborated,
      "Another report within 200 m in the last 2 hours.",
      "No other report within 200 m in the last 2 hours.",
    ),
  ];

  const score = signals.reduce((n, s) => n + s.points, 0);
  return { score, label: labelFor(score), signals };
}

// ---- Case helpers (a human decision always wins over the score) ----

export function effectiveLabel(c: Case): VerificationLabel {
  const v = c.verification;
  if (v?.decision) return v.decision.decision === "genuine" ? "Verified" : "Suspicious";
  return v?.label ?? "Verified"; // cases saved before verification existed
}

export function isFlagged(c: Case): boolean {
  return c.verification?.decision?.decision === "fake";
}

// Shown in the main queue and Next actions: not flagged, and not waiting on a review.
export function isQueueVisible(c: Case): boolean {
  return !isFlagged(c) && effectiveLabel(c) !== "Suspicious";
}

// The separate "Needs review" list: suspicious and no human decision yet.
export function isAwaitingReview(c: Case): boolean {
  return !isFlagged(c) && effectiveLabel(c) === "Suspicious";
}
