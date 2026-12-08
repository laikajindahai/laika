import { createListStore } from "./localList";
import type { Contact, Org, ServiceType } from "./types";

// The contacts directory: NGOs registered on the platform, a few public services, and any contacts an
// admin adds. All phone numbers are fictional demo numbers.

export const SERVICE_LABEL: Record<ServiceType, string> = {
  NGO: "Rescue NGO",
  vet_hospital: "Vet hospital",
  wildlife: "Wildlife rescue",
  municipality: "Municipality",
  gaushala: "Gaushala",
  snake_handler: "Verified snake handler",
  police_spca: "Police / SPCA",
};

// Display order for directories.
export const TYPE_ORDER: ServiceType[] = [
  "vet_hospital",
  "NGO",
  "wildlife",
  "gaushala",
  "snake_handler",
  "municipality",
  "police_spca",
];

const ALL_DAY = "Open 24 hours";

// Public services (not NGOs): they are listed for citizens but never get offers.
export const PUBLIC_SERVICES: Contact[] = [
  { id: "ps1", name: "Bengaluru Wildlife Rescue Line", role: "Duty handler", type: "wildlife", phone: "+91 90000 10101", area: "Citywide", hours: ALL_DAY, services: ["Wildlife rescue", "Forest department liaison"], lat: 12.9716, lng: 77.5946 },
  { id: "ps2", name: "Municipal Animal Husbandry Cell (South)", role: "Animal husbandry officer", type: "municipality", phone: "+91 90000 10102", area: "South zone", hours: "Mon to Sat, 10 am to 5 pm", services: ["Carcass removal", "Stray complaints"], lat: 12.9308, lng: 77.5838 },
  { id: "ps3", name: "Municipal Rabies and ABC Team", role: "Rabies and ABC desk", type: "municipality", phone: "+91 90000 10103", area: "Citywide", hours: ALL_DAY, services: ["Rabies response", "ABC team", "Bite follow-up"], lat: 12.9634, lng: 77.5855 },
  { id: "ps4", name: "City SPCA Cruelty Desk", role: "Cruelty complaints", type: "police_spca", phone: "+91 90000 10104", area: "Citywide", hours: ALL_DAY, services: ["Cruelty complaints", "Evidence guidance"], lat: 12.9767, lng: 77.5993 },
  { id: "ps5", name: "Jayanagar Police Station (animal cruelty)", role: "Police, animal cruelty", type: "police_spca", phone: "+91 90000 10105", area: "Jayanagar, South", hours: ALL_DAY, services: ["Police complaints", "Animal cruelty cases"], lat: 12.9299, lng: 77.5826 },
];

const extras = createListStore<Contact>("extraContacts");
export const useExtraContacts = extras.useList;

export function addExtraContact(c: Omit<Contact, "id" | "lat" | "lng"> & { lat?: number; lng?: number }): Contact {
  const created: Contact = { lat: 12.9716, lng: 77.5946, ...c, id: `xc-${Date.now().toString(36)}` };
  extras.write([...extras.read(), created]);
  return created;
}

export function removeExtraContact(id: string): void {
  extras.write(extras.read().filter((c) => c.id !== id));
}

export interface DirectoryEntry {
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
  source: "ngo" | "service" | "custom";
  verified: boolean;
  orgId?: string;
}

// Orgs plus public services plus admin-added contacts, as one directory.
export function buildDirectory(orgs: Org[], custom: Contact[]): DirectoryEntry[] {
  const fromOrgs: DirectoryEntry[] = orgs.map((o) => ({
    id: o.id,
    name: o.name,
    role: `${o.contactPerson}, contact person`,
    type: o.type,
    phone: o.phone,
    area: o.serviceArea,
    hours: o.open24x7 ? ALL_DAY : "Daily, 9 am to 8 pm",
    services: [`Handles ${o.species.join(", ")}`, o.kennels.total > 0 ? `${o.kennels.total} kennels` : "No kennels listed"],
    lat: o.lat,
    lng: o.lng,
    source: "ngo",
    verified: o.verified,
    orgId: o.id,
  }));
  const fromServices: DirectoryEntry[] = PUBLIC_SERVICES.map((c) => ({ ...c, source: "service", verified: true }));
  const fromCustom: DirectoryEntry[] = custom.map((c) => ({ ...c, source: "custom", verified: true }));
  return [...fromOrgs, ...fromServices, ...fromCustom];
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s/g, "")}`;
}
