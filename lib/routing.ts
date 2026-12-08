import type { ServiceType, Species, Urgency } from "./types";

// Case -> the kind of organization that suits it best (PRD 8.1, 33).
// Injured dog/cat -> vet hospital, cattle -> gaushala, snake -> verified handler,
// bird -> wildlife rescue, cruelty -> police/SPCA, dead animal -> municipality.
// General rescue NGOs can take any of these too (see lib/offers.ts).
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
