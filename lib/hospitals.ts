import { useEffect, useMemo, useState } from "./reactHooks";
import { action } from "./backend";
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

// The directory itself is the bundled public data (data/hospitals.json). The only thing that changes is
// which listings an admin has hidden: a list of ids kept on the server ("listingHidden").
const hiddenStore = createListStore<string>("listingHidden");

// On the server the bundled data is installed directly (lib/server/listings.ts); the browser loads it on
// demand, so it stays out of the page bundles.
type G = typeof globalThis & { __laikaListings?: Listing[] };
let bundled: Listing[] | null = null;
const source = (): Listing[] => (globalThis as G).__laikaListings ?? bundled ?? [];

function withHidden(list: Listing[], hidden: string[]): Listing[] {
  if (hidden.length === 0) return list;
  const h = new Set(hidden);
  return list.map((l) => (h.has(l.id) ? { ...l, hidden: true } : l));
}

export function readListings(): Listing[] {
  return withHidden(source(), hiddenStore.read());
}

// The directory with the admin's hidden flags. Every browser gets it, logged in or not.
export function useListings(): Listing[] {
  const hidden = hiddenStore.useList();
  const [list, setList] = useState<Listing[]>(source());
  useEffect(() => {
    if (bundled) return;
    let live = true;
    import("@/data/hospitals.json").then((mod) => {
      bundled = (mod as unknown as { default: Listing[] }).default;
      if (live) setList(bundled);
    });
    return () => {
      live = false;
    };
  }, []);
  return useMemo(() => withHidden(list, hidden), [list, hidden]);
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

// The directory is bundled with the app, so there is nothing to import: this reports what is there.
export async function importListings(): Promise<ImportResult> {
  const mod = (await import("@/data/hospitals.json")) as unknown as { default: Listing[] };
  return { imported: 0, updated: 0, skipped: mod.default.length };
}

// "Load demo data": every listing visible again.
export function resetListingsImpl(): ImportResult {
  hiddenStore.write([]);
  return { imported: 0, updated: 0, skipped: source().length };
}

export function setListingHiddenImpl(id: string, hidden: boolean): void {
  const now = hiddenStore.read().filter((x) => x !== id);
  hiddenStore.write(hidden ? [...now, id] : now);
}

export const resetListings = action("resetListings", resetListingsImpl);
export const setListingHidden = action("setListingHidden", setListingHiddenImpl);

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
