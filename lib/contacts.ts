import { getRegisteredOrgs, type RegisteredOrg } from "./orgAccounts";
import type { Contact, Organization, ServiceType } from "./types";

// Seeded demo data. All names are placeholders and all phone numbers are fictional.

export const SERVICE_LABEL: Record<ServiceType, string> = {
  NGO: "Rescue NGO",
  vet_hospital: "Vet hospital",
  wildlife: "Wildlife rescue",
  municipality: "Municipality",
  gaushala: "Gaushala",
  snake_handler: "Verified snake handler",
  police_spca: "Police / SPCA",
};

export const organizations: Organization[] = [
  { id: "o1", name: "Compassion Paws Trust", type: "NGO", area: "HSR Layout, Koramangala", verified: true },
  { id: "o2", name: "Street Dog Rescue Bengaluru", type: "NGO", area: "Indiranagar, Jayanagar", verified: true },
  { id: "o3", name: "Koramangala 24x7 Vet Clinic", type: "vet_hospital", area: "Koramangala, HSR Layout", verified: true },
  { id: "o4", name: "Hosur Road Animal Hospital", type: "vet_hospital", area: "Silk Board, Electronic City", verified: true },
  { id: "o5", name: "Bengaluru Wildlife Rescue Line", type: "wildlife", area: "Citywide", verified: true },
  { id: "o6", name: "Raptor and Bird Care Centre", type: "wildlife", area: "Basavanagudi, Jayanagar", verified: true },
  { id: "o7", name: "Municipal Animal Husbandry Cell (South)", type: "municipality", area: "South zone", verified: true },
  { id: "o8", name: "Municipal Rabies and ABC Team", type: "municipality", area: "Citywide", verified: true },
  { id: "o9", name: "Hebbal Gaushala", type: "gaushala", area: "North, Hebbal", verified: true },
  { id: "o10", name: "Electronic City Goshala", type: "gaushala", area: "Hosur Road, Electronic City", verified: true },
  { id: "o11", name: "South Bengaluru Snake Rescuers", type: "snake_handler", area: "South, Jayanagar, HSR", verified: true },
  { id: "o12", name: "East Bengaluru Snake Helpline", type: "snake_handler", area: "Indiranagar, Whitefield", verified: true },
  { id: "o13", name: "City SPCA Cruelty Desk", type: "police_spca", area: "Citywide", verified: true },
  { id: "o14", name: "Jayanagar Police Station (animal cruelty)", type: "police_spca", area: "Jayanagar, South", verified: true },
];

const DAY = "Daily, 9 am to 8 pm";
const ALL_DAY = "Open 24 hours";

export const contacts: Contact[] = [
  { id: "k1", orgId: "o1", name: "Anita (coordinator)", role: "Rescue coordinator", phone: "+91 90000 10001", areas: ["hsr", "koramangala", "silk board", "btm"], lat: 12.9116, lng: 77.6389, available24x7: true, hours: ALL_DAY, services: ["Street animal rescue", "Ambulance coordination", "Foster placement"] },
  { id: "k2", orgId: "o2", name: "Imran (duty desk)", role: "Duty desk", phone: "+91 90000 10002", areas: ["indiranagar", "jayanagar", "jp nagar", "mg road"], lat: 12.9719, lng: 77.6412, available24x7: false, hours: DAY, services: ["Street dog rescue", "ABC support", "Feeder support"] },
  { id: "k3", orgId: "o3", name: "Dr. Rao", role: "Emergency vet", phone: "+91 90000 10003", areas: ["koramangala", "hsr", "btm"], lat: 12.9352, lng: 77.6245, available24x7: true, hours: ALL_DAY, services: ["Emergency surgery", "Trauma triage", "Isolation ward"] },
  { id: "k4", orgId: "o4", name: "Dr. Shetty", role: "Emergency vet", phone: "+91 90000 10004", areas: ["silk board", "hosur", "electronic city", "bommanahalli"], lat: 12.9087, lng: 77.6236, available24x7: true, hours: ALL_DAY, services: ["Emergency care", "X-ray", "Large-animal consult"] },
  { id: "k5", orgId: "o5", name: "Wildlife helpline", role: "Duty handler", phone: "+91 90000 10005", areas: [], lat: 12.9716, lng: 77.5946, available24x7: true, hours: ALL_DAY, services: ["Wildlife rescue", "Forest department liaison", "Mammal and reptile calls"] },
  { id: "k6", orgId: "o6", name: "Kavya (bird care)", role: "Bird rescuer", phone: "+91 90000 10006", areas: ["basavanagudi", "jayanagar", "bull temple"], lat: 12.9421, lng: 77.5757, available24x7: false, hours: DAY, services: ["Bird rescue", "Raptor rehab", "Manja injury care"] },
  { id: "k7", orgId: "o7", name: "South zone cell", role: "Animal husbandry officer", phone: "+91 90000 10007", areas: ["jayanagar", "basavanagudi", "btm", "hsr"], lat: 12.9308, lng: 77.5838, available24x7: false, hours: "Mon to Sat, 10 am to 5 pm", services: ["Carcass removal", "Stray complaints", "Linked tickets"] },
  { id: "k8", orgId: "o8", name: "Rabies response desk", role: "Rabies and ABC desk", phone: "+91 90000 10008", areas: [], lat: 12.9634, lng: 77.5855, available24x7: true, hours: ALL_DAY, services: ["Rabies response", "ABC team", "Bite follow-up"] },
  { id: "k9", orgId: "o9", name: "Hebbal gaushala desk", role: "Large-animal desk", phone: "+91 90000 10009", areas: ["hebbal", "yelahanka", "rt nagar"], lat: 13.0358, lng: 77.597, available24x7: false, hours: DAY, services: ["Cattle shelter", "Large-animal ambulance", "Owner tracing"] },
  { id: "k10", orgId: "o10", name: "E-City goshala desk", role: "Large-animal desk", phone: "+91 90000 10010", areas: ["hosur", "electronic city", "silk board", "bommanahalli"], lat: 12.8452, lng: 77.6602, available24x7: true, hours: ALL_DAY, services: ["Cattle shelter", "Highway accident response", "Large-animal ambulance"] },
  { id: "k11", orgId: "o11", name: "Girish (verified handler)", role: "Snake handler", phone: "+91 90000 10011", areas: ["jayanagar", "hsr", "btm", "basavanagudi"], lat: 12.925, lng: 77.5938, available24x7: true, hours: ALL_DAY, services: ["Snake rescue", "Safe release", "Bite referral"] },
  { id: "k12", orgId: "o12", name: "Helpline desk", role: "Snake handler", phone: "+91 90000 10012", areas: ["indiranagar", "whitefield", "koramangala"], lat: 12.9784, lng: 77.6408, available24x7: false, hours: DAY, services: ["Snake rescue", "Safe release"] },
  { id: "k13", orgId: "o13", name: "SPCA duty officer", role: "Cruelty complaints", phone: "+91 90000 10013", areas: [], lat: 12.9767, lng: 77.5993, available24x7: true, hours: ALL_DAY, services: ["Cruelty complaints", "Evidence guidance", "Case follow-up"] },
  { id: "k14", orgId: "o14", name: "Station duty desk", role: "Police, animal cruelty", phone: "+91 90000 10014", areas: ["jayanagar", "south"], lat: 12.9299, lng: 77.5826, available24x7: true, hours: ALL_DAY, services: ["Police complaints", "Animal cruelty cases"] },
];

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

export interface DirectoryEntry {
  contact: Contact;
  org: Organization;
  type: ServiceType;
}

// Bengaluru centre: registered orgs have no coordinates yet, so GPS matching treats them as central.
const CITY_CENTRE = { lat: 12.9716, lng: 77.5946 };

function fromRegistered(r: RegisteredOrg): { org: Organization; contact: Contact } {
  return {
    org: { id: r.id, name: r.name, type: r.type, area: r.serviceArea, verified: r.verified },
    contact: {
      id: `k-${r.id}`,
      orgId: r.id,
      name: r.contactPerson,
      role: "Contact person",
      phone: r.phone,
      areas: r.serviceArea
        .toLowerCase()
        .split(/[,;]/)
        .map((x) => x.trim())
        .filter(Boolean),
      lat: CITY_CENTRE.lat,
      lng: CITY_CENTRE.lng,
      available24x7: r.open24x7,
      hours: r.open24x7 ? ALL_DAY : "Business hours",
      services: [`Handles ${r.species.join(", ")}`, r.kennels > 0 ? `${r.kennels} kennels` : "No kennels listed"],
    },
  };
}

// Seeded directory plus any organization registered in this browser. Pending orgs are included
// (flagged verified: false) so the org side can see them; routing and the citizen list skip them.
export function allOrganizations(regs: RegisteredOrg[] = getRegisteredOrgs()): Organization[] {
  return [...organizations, ...regs.map((r) => fromRegistered(r).org)];
}

export function allContacts(regs: RegisteredOrg[] = getRegisteredOrgs()): Contact[] {
  return [...contacts, ...regs.map((r) => fromRegistered(r).contact)];
}

export function getOrg(id: string): Organization | undefined {
  return allOrganizations().find((o) => o.id === id);
}

export function getContact(id: string | undefined): Contact | undefined {
  return id ? allContacts().find((c) => c.id === id) : undefined;
}

export function directory(regs: RegisteredOrg[] = getRegisteredOrgs()): DirectoryEntry[] {
  const orgs = allOrganizations(regs);
  return allContacts(regs).flatMap((contact) => {
    const org = orgs.find((o) => o.id === contact.orgId);
    return org ? [{ contact, org, type: org.type }] : [];
  });
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s/g, "")}`;
}
