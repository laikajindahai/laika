import { allVolunteers } from "./volunteers";
import type { Case, Vehicle, Volunteer } from "./types";

// Claim-with-ETA matching (PRD 8.1, 8.2): on-shift only, then skills, vehicle fit and distance.
// Reliability is private and only nudges the order. It is never shown anywhere.

function vehicleFit(c: Case, v: Vehicle): number {
  if (c.species === "cow") return v === "pickup" ? 2 : -1;
  const needsTransport = c.urgency === "CRITICAL" || c.urgency === "HIGH";
  if (c.species === "bird" || c.species === "snake" || !needsTransport) {
    return v === "pickup" ? 0.5 : 1;
  }
  return { car: 2, pickup: 1.5, "two-wheeler": 0.5, none: -0.5 }[v];
}

function needed(c: Case): string {
  return c.species === "other" ? "general" : c.species;
}

// On shift, and either has the species skill or is a general responder.
export function isEligible(c: Case, v: Volunteer): boolean {
  return v.onShift && (v.skills.includes(needed(c)) || v.skills.includes("general"));
}

// Higher is better: skill match, vehicle fit, a small private reliability nudge, minus distance.
export function scoreRescuer(c: Case, v: Volunteer): number {
  return (v.skills.includes(needed(c)) ? 3 : 0) + vehicleFit(c, v.vehicle) + v.reliability - v.distanceKm * 0.4;
}

export function rankVolunteers(c: Case, pool: Volunteer[] = allVolunteers()): Volunteer[] {
  return pool
    .filter((v) => isEligible(c, v))
    .map((v) => ({ v, score: scoreRescuer(c, v) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.v);
}

export function etaMinutes(v: Volunteer): number {
  return Math.round(4 + v.distanceKm * 3);
}

export const VEHICLE_LABEL: Record<Vehicle, string> = {
  car: "Car",
  "two-wheeler": "Two-wheeler",
  pickup: "Pickup",
  none: "On foot",
};
