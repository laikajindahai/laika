import type { Message } from "./messages";
import type { Notification } from "./notifications";
import { SUPERTAILS_LISTING_ID } from "./demoLogins";
import type { Org, StoreData } from "./types";

// "Load demo data" resets the app to exactly this: one demo organization (Supertails, linked to its
// imported directory listing), no volunteers and no cases. The 112 imported hospital listings are
// loaded separately (see resetDemo in lib/store.ts). Volunteers register themselves.

// SHA-256 of `${salt}:${secret}` (see hashSecret in lib/accounts.ts), so no plain password is stored.
const SUPERTAILS_SALT = "supertails-demo-salt";
const SUPERTAILS_HASH = "c67fef59c768fe4a42494ce82e1fd6a4ccf77315118100ae5435921ae695922c";

interface SeedBundle {
  data: StoreData;
  notifications: Notification[];
  messages: Message[];
  myReports: string[];
}

export function buildSeed(nowMs: number): SeedBundle {
  const supertails: Org = {
    id: "org-supertails",
    name: "Supertails Bannerghatta Road Pet Clinic & Grooming Centre",
    type: "hospital",
    registrationNumber: "Demo access",
    contactPerson: "Demo Contact",
    // A made-up account number, editable in the organization profile. The listing keeps its own public
    // number and Call button.
    phone: "+91 90000 10009",
    email: "supertails@demo.pawalert",
    address: "29/2, Bannerghatta Rd, Vijayashri Layout, Syndicate Bank Colony, Omkar Nagar, Hulimavu, Bengaluru, Karnataka 560076, India",
    serviceArea: "Hulimavu, Bannerghatta Road, 560076",
    lat: 12.8825101,
    lng: 77.5958304,
    species: ["dog", "cat"],
    kennels: { total: 4, used: 0 },
    open24x7: true,
    emergency: true,
    listingId: SUPERTAILS_LISTING_ID,
    demoAccess: true,
    salt: SUPERTAILS_SALT,
    passwordHash: SUPERTAILS_HASH,
    verified: true,
    createdAt: new Date(nowMs).toISOString(),
  };
  return {
    data: { animals: [], reports: [], cases: [], orgs: [supertails], volunteers: [] },
    notifications: [],
    messages: [],
    myReports: [],
  };
}
