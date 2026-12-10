import { hashSecret, randomSalt } from "./accounts";
import { action } from "./backend";
import { addOrg, addVolunteer, getSnapshotData } from "./store";
import type { Org, VolunteerRec } from "./types";

// Demo tool: three labelled test organizations (NGO, veterinarian, hospital) with on-shift volunteers,
// so dispatch has something to rank. Placeholder phones only (+91 90000 2xxxx). Every name ends in
// "(Test)". Login for all three: the email below with the password Test@2026. Safe to run twice.

export const TEST_PASSWORD = "Test@2026";

const ORGS: Omit<Org, "salt" | "passwordHash" | "createdAt">[] = [
  {
    id: "org-test-ngo",
    name: "Green Paws Rescue (Test)",
    type: "ngo",
    registrationNumber: "TEST-0001",
    contactPerson: "Test Contact",
    phone: "+91 90000 20001",
    email: "test-ngo@demo.pawalert",
    address: "Test address, Koramangala, Bengaluru",
    serviceArea: "Koramangala, HSR Layout",
    lat: 12.9352,
    lng: 77.6245,
    species: ["dog", "cat", "bird", "cow", "snake"],
    kennels: { total: 8, used: 2 },
    open24x7: true,
    rating: { count: 34, mean: 4.5 },
    test: true,
    verified: true,
  },
  {
    id: "org-test-vet",
    name: "Rao Veterinary Clinic (Test)",
    type: "veterinarian",
    registrationNumber: "TEST-0002",
    contactPerson: "Test Vet",
    phone: "+91 90000 20002",
    email: "test-vet@demo.pawalert",
    address: "Test address, Indiranagar, Bengaluru",
    serviceArea: "Indiranagar, Domlur",
    lat: 12.9784,
    lng: 77.6408,
    species: ["dog", "cat", "bird"],
    kennels: { total: 4, used: 1 },
    open24x7: false,
    emergency: false,
    rating: { count: 12, mean: 4.1 },
    test: true,
    verified: true,
  },
  {
    id: "org-test-hospital",
    name: "City Animal Hospital (Test)",
    type: "hospital",
    registrationNumber: "TEST-0003",
    contactPerson: "Test Admin",
    phone: "+91 90000 20003",
    email: "test-hospital@demo.pawalert",
    address: "Test address, Jayanagar, Bengaluru",
    serviceArea: "Jayanagar, JP Nagar",
    lat: 12.925,
    lng: 77.5938,
    species: ["dog", "cat", "cow", "bird"],
    kennels: { total: 10, used: 3 },
    open24x7: true,
    emergency: true,
    rating: { count: 5, mean: 4.8 },
    test: true,
    verified: true,
  },
];

const VOLS: { org: string; name: string; phone: string; vehicle: VolunteerRec["vehicle"] }[] = [
  { org: "org-test-ngo", name: "Test Volunteer One", phone: "+91 90000 21001", vehicle: "car" },
  { org: "org-test-ngo", name: "Test Volunteer Two", phone: "+91 90000 21002", vehicle: "bike" },
  { org: "org-test-vet", name: "Test Volunteer Three", phone: "+91 90000 21003", vehicle: "bike" },
  { org: "org-test-hospital", name: "Test Volunteer Four", phone: "+91 90000 21004", vehicle: "van" },
  { org: "org-test-hospital", name: "Test Volunteer Five", phone: "+91 90000 21005", vehicle: "car" },
];

export async function addTestOrganizationsImpl(): Promise<number> {
  const have = new Set(getSnapshotData().orgs.map((o) => o.id));
  let added = 0;
  for (const o of ORGS) {
    if (have.has(o.id)) continue;
    const salt = randomSalt();
    addOrg({ ...o, salt, passwordHash: await hashSecret(TEST_PASSWORD, salt), createdAt: new Date().toISOString() });
    added++;
  }
  const haveVol = new Set(getSnapshotData().volunteers.map((v) => v.id));
  for (const [i, v] of VOLS.entries()) {
    const id = `vol-test-${i + 1}`;
    if (haveVol.has(id)) continue;
    const org = ORGS.find((o) => o.id === v.org)!;
    const salt = randomSalt();
    addVolunteer({
      id,
      orgId: v.org,
      name: v.name,
      phone: v.phone,
      area: org.serviceArea,
      lat: org.lat + 0.004,
      lng: org.lng + 0.004,
      skills: ["first aid", "capture", "driving"],
      animals: ["dog", "cat", "bird", "cow"],
      vehicle: v.vehicle,
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      from: "00:00",
      to: "23:59",
      languages: ["English", "Hindi", "Kannada"],
      onShift: true,
      approval: "approved",
      reliability: 0.8,
      salt,
      pinHash: await hashSecret("1234", salt),
      createdAt: new Date().toISOString(),
    });
  }
  return added;
}

// Changes to shared data run on the server (see lib/backend.ts).
export const addTestOrganizations = action("addTestOrganizations", addTestOrganizationsImpl);
