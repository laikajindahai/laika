import { seedVolunteers } from "./mockData";
import type { Case, Vehicle, Volunteer } from "./types";

// Claim-with-ETA matching (PRD 8.1, 8.2): on-shift only, then skills, vehicle fit and distance.
// Reliability is private and only nudges the order. It is never shown anywhere.

function vehicleFit(c: Case, v: Vehicle): number {
  if (c.species === "cow") return v === "pickup" ? 2 : -1;
  const needsTransport = c.urgency === "CRITICAL" || c.urgency === "HIGH";
  if (c.species === "bird" || c.species === "snake" || !needsTransport) {
    return v === "pickup" ? 0.5 : 1;
  }
  return { car: 2, pickup: 1.5, "two-wheeler": 0.5 }[v];
}

export function rankVolunteers(c: Case): Volunteer[] {
  const need = c.species === "other" ? "general" : c.species;
  return seedVolunteers
    .filter((v) => v.onShift && (v.skills.includes(need) || v.skills.includes("general")))
    .map((v) => ({
      v,
      score:
        (v.skills.includes(need) ? 3 : 0) + vehicleFit(c, v.vehicle) + v.reliability - v.distanceKm * 0.4,
    }))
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
};
