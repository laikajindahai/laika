import { useEffect, useState } from "react";
import { createListStore } from "./localList";
import { distanceKm } from "./routing";
import type { Species } from "./types";

// Directory listings imported from public sources (data/hospitals.json, made by
// scripts/import-hospitals.mjs). They are phone-directory entries only: not NGOs, no logins, and the
// offer and matching engines never read this list (they only read the onboarded orgs in the store).

export type ListingType = "vet hospital" | "vet clinic" | "govt vet hospital" | "wildlife" | "NGO" | "helpline";

export const LISTING_TYPES: ListingType[] = ["vet hospital", "vet clinic", "govt vet hospital", "wildlife", "NGO", "helpline"];

export const LISTING_TYPE_LABEL: Record<ListingType, string> = {
  "vet hospital": "Vet hospital",
  "vet clinic": "Vet clinic",
  "govt vet hospital": "Govt vet hospital",
  wildlife: "Wildlife",
  NGO: "NGO",
  helpline: "Helpline",
};

export interface Listing {
  id: string;
  name: string;
  originalName?: string;
  type: ListingType;
  area: string | null;
  zone: string | null;
  address: string | null;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  citywide: boolean;
  primaryPhone: string | null;
  phones: string[];
  open24x7: boolean;
  open24x7Claimed: boolean;
  emergency: boolean;
  emergencyNote?: string;
  ambulanceMentioned: boolean;
  ambulanceNote?: string;
  speciesHandled: string[];
  speciesTags: string[];
  services: string[];
  hours: string | null;
  website: string | null;
  rating: number | null;
  ratingCount: number | null;
  ratingSource: string | null;
  suitabilityScore: number | null;
  topInZone: boolean;
  overallTop10: boolean;
  dateChecked: string | null;
  sourceUrls: string[];
  status: "Listed (not onboarded)";
  label: string;
  sameNameAsAnother: boolean;
  hidden?: boolean; // set by an admin, never by an import
}

const store = createListStore<Listing>("hospitalListings");
const useStoredListings = store.useList;
export const readListings = store.read;

// The directory as this browser has it. A browser where no admin ever imported it (every citizen's phone)
// gets the bundled public directory, loaded on demand, so citizens always see the contacts.
let bundled: Listing[] | null = null;
export function useListings(): Listing[] {
  const stored = useStoredListings();
  const [fallback, setFallback] = useState<Listing[]>(bundled ?? []);
  useEffect(() => {
    if (stored.length > 0 || bundled) return;
    let live = true;
    import("@/data/hospitals.json").then((mod) => {
      bundled = (mod as unknown as { default: Listing[] }).default;
      if (live) setFallback(bundled);
    });
    return () => {
      live = false;
    };
  }, [stored.length]);
  return stored.length > 0 ? stored : fallback;
}

export const NEARBY_KM = 5;

// Organizations within `radiusKm` of a point that a citizen can call: not hidden by an admin, with a phone
// number and a map pin. Nearest first. Citywide helplines have no pin and are not included.
export function withinRadius(listings: Listing[], lat: number | undefined, lng: number | undefined, radiusKm = NEARBY_KM): (Listing & { km: number })[] {
  if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  return listings
    .filter((l) => !l.hidden && l.primaryPhone && hasPin(l))
    .map((l) => ({ ...l, km: distanceKm(lat, lng, l.lat as number, l.lng as number) }))
    .filter((l) => l.km <= radiusKm)
    .sort((a, b) => a.km - b.km);
}

export interface ImportResult {
  imported: number;
  updated: number;
  skipped: number;
}

// Loads data/hospitals.json (fetched on demand so it stays out of the page bundle). Idempotent: a
// listing is matched on its id, so a second run adds nothing. An admin's "hidden" choice is kept.
export async function importListings(): Promise<ImportResult> {
  const mod = (await import("@/data/hospitals.json")) as unknown as { default: Listing[] };
  const incoming = mod.default;
  const current = store.read();
  const byId = new Map(current.map((l) => [l.id, l]));
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  for (const rec of incoming) {
    const have = byId.get(rec.id);
    if (!have) {
      byId.set(rec.id, rec);
      imported++;
      continue;
    }
    const { hidden, ...rest } = have;
    if (JSON.stringify(rest) === JSON.stringify(rec)) {
      skipped++;
    } else {
      byId.set(rec.id, hidden ? { ...rec, hidden } : rec);
      updated++;
    }
  }
  store.write([...byId.values()]);
  return { imported, updated, skipped };
}

// "Load demo data": the listings go back to exactly the imported 112 (hidden flags are cleared).
export async function resetListings(): Promise<ImportResult> {
  store.write([]);
  return importListings();
}

export function setListingHidden(id: string, hidden: boolean): void {
  store.write(store.read().map((l) => (l.id === id ? { ...l, hidden: hidden || undefined } : l)));
}

export function hasPin(l: Listing): l is Listing & { lat: number; lng: number } {
  return !l.citywide && Number.isFinite(l.lat) && Number.isFinite(l.lng);
}

export function listingKm(l: Listing, here: { lat: number; lng: number } | null): number | null {
  return here && hasPin(l) ? distanceKm(here.lat, here.lng, l.lat, l.lng) : null;
}

const SPECIES_TAG: Record<Species, string | null> = {
  dog: "dog",
  cat: "cat",
  cow: "cow",
  bird: "bird",
  snake: "snake",
  other: null,
};

// The nearest listings that have a phone number and can take this species. A listing that does not
// say which species it handles stays in the list (it is shown as "Species not listed").
export function nearestForCase(
  listings: Listing[],
  lat: number | undefined,
  lng: number | undefined,
  species: Species,
  limit = 5,
): (Listing & { km: number })[] {
  if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const tag = SPECIES_TAG[species];
  return listings
    .filter((l) => !l.hidden && l.primaryPhone && hasPin(l))
    .filter((l) => !tag || l.speciesTags.length === 0 || l.speciesTags.includes(tag))
    .map((l) => ({ ...l, km: distanceKm(lat, lng, l.lat as number, l.lng as number) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

export function formatCheckedDate(iso: string | null): string {
  if (!iso) return "date not recorded";
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function listingTel(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
