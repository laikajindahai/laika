import { allContacts, allOrganizations } from "./contacts";
import type { Contact, Location, ServiceType, Species, Urgency } from "./types";

// Case -> service routing (PRD 8.1, 33): the right service by type, then the nearest contact.

// Injured dog/cat -> vet hospital, cattle -> gaushala, snake -> verified handler,
// bird -> wildlife rescue, cruelty -> police/SPCA, dead animal -> municipality.
export function routeService(species: Species, urgency: Urgency, parameters: string[]): ServiceType {
  const has = (p: string) => parameters.some((x) => x.startsWith(p));
  if (has("Possible cruelty")) return "police_spca";
  if (has("Dead animal")) return "municipality";
  if (has("Biting or aggression") || has("Bite reported")) return "municipality";

  switch (species) {
    case "cow":
      return "gaushala";
    case "snake":
      return "snake_handler";
    case "bird":
      return "wildlife";
    case "dog":
    case "cat":
      return urgency === "CRITICAL" || urgency === "HIGH" ? "vet_hospital" : "NGO";
    default:
      return urgency === "CRITICAL" ? "vet_hospital" : "NGO";
  }
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export interface ServiceMatch {
  contact: Contact;
  distanceKm?: number;
}

// Best contact of the given type: nearest by GPS when we have it, else by landmark area words.
export function matchService(serviceType: ServiceType, loc: Location): ServiceMatch {
  // Only verified organizations are routed to; "Pending verification" ones wait for approval.
  const orgs = allOrganizations();
  const pool = allContacts().filter((c) => {
    const org = orgs.find((o) => o.id === c.orgId);
    return org?.type === serviceType && org.verified;
  });
  const hasGps = loc.lat !== undefined && loc.lng !== undefined;

  if (hasGps) {
    let best = pool[0];
    let bestKm = Infinity;
    for (const c of pool) {
      const km = distanceKm(loc.lat!, loc.lng!, c.lat, c.lng) - (c.available24x7 ? 0.3 : 0);
      if (km < bestKm) {
        best = c;
        bestKm = km;
      }
    }
    return { contact: best, distanceKm: Math.round(distanceKm(loc.lat!, loc.lng!, best.lat, best.lng) * 10) / 10 };
  }

  const place = loc.landmark.toLowerCase();
  let best = pool[0];
  let bestScore = -1;
  for (const c of pool) {
    const score = c.areas.filter((a) => place.includes(a)).length * 2 + (c.available24x7 ? 1 : 0);
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return { contact: best };
}
