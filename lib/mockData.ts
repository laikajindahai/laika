import { DEMO_NGO_EMAIL, DEMO_VOLUNTEER_PHONE } from "./demoLogins";
import type { Message } from "./messages";
import type { Notification } from "./notifications";
import { distanceKm } from "./routing";
import { verifyReport } from "./verify";
import type {
  Animal,
  Case,
  CaseStatus,
  Channel,
  Offer,
  Org,
  OrgKind,
  Report,
  ServiceType,
  Species,
  StoreData,
  TimelineEvent,
  Urgency,
  Vehicle,
  VolunteerRec,
} from "./types";

// Realistic demo data for the platform: 8 organizations across Bengaluru, 14 volunteers, and 12
// cases spread over the whole lifecycle. "Load demo data" in the admin console resets to this.
// All phone numbers, emails and registration numbers are fictional.

// SHA-256 of `${salt}:${secret}` (see hashSecret in lib/accounts.ts), so no plain secret is stored.
const NGO_SALT = "demo-ngo-salt";
const NGO_HASH = "4bef78b9b1b45bf72e1f420c6c01c1865e4310d0224ee0749f1fcf675a521a2c";
const VOL_SALT = "demo-vol-salt";
const VOL_HASH = "0c93bc159442c0939535cda542be6cc78cc3faa7a7a135d161db9b716debad74";

interface OrgSeed {
  id: string;
  name: string;
  type: OrgKind;
  reg: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  species: string[];
  kennels: [number, number]; // total, used
  open24x7: boolean;
  verified: boolean;
}

const ORG_SEEDS: OrgSeed[] = [
  { id: "org-koramangala", name: "Koramangala Animal Rescue Trust", type: "NGO", reg: "KA/ARC/2018/0412", contact: "Anita Menon", phone: "+91 90000 10001", email: DEMO_NGO_EMAIL, address: "5th Block, Koramangala, Bengaluru 560095", area: "Koramangala, BTM, HSR", lat: 12.9352, lng: 77.6245, species: ["dog", "cat", "bird"], kennels: [24, 17], open24x7: true, verified: true },
  { id: "org-indiranagar", name: "Indiranagar Paws Foundation", type: "NGO", reg: "KA/PAW/2020/0187", contact: "Rekha Pillai", phone: "+91 90000 10002", email: "indiranagar@pawrescue.example", address: "12th Main, Indiranagar, Bengaluru 560038", area: "Indiranagar, Domlur, Ulsoor", lat: 12.9784, lng: 77.6408, species: ["dog", "cat", "cow"], kennels: [16, 11], open24x7: false, verified: true },
  { id: "org-jayanagar", name: "Jayanagar Pet Hospital", type: "vet_hospital", reg: "KA/VET/2015/0921", contact: "Dr. Suresh Rao", phone: "+91 90000 10003", email: "jayanagar@pawrescue.example", address: "4th T Block, Jayanagar, Bengaluru 560041", area: "Jayanagar, JP Nagar, Basavanagudi", lat: 12.925, lng: 77.5938, species: ["dog", "cat", "bird"], kennels: [12, 8], open24x7: true, verified: true },
  { id: "org-whitefield", name: "Whitefield Wildlife Rescue", type: "wildlife", reg: "KA/WLR/2019/0334", contact: "Kavitha Hegde", phone: "+91 90000 10004", email: "whitefield@pawrescue.example", address: "ITPL Main Road, Whitefield, Bengaluru 560066", area: "Whitefield, Marathahalli, KR Puram", lat: 12.9698, lng: 77.75, species: ["bird", "snake", "other"], kennels: [10, 4], open24x7: true, verified: true },
  { id: "org-hsr", name: "HSR Street Dog Care", type: "NGO", reg: "KA/SDC/2021/0556", contact: "Vikram Patil", phone: "+91 90000 10005", email: "hsr@pawrescue.example", address: "27th Main, HSR Layout, Bengaluru 560102", area: "HSR Layout, Bellandur, Silk Board", lat: 12.9116, lng: 77.6389, species: ["dog", "cat"], kennels: [14, 12], open24x7: false, verified: true },
  { id: "org-yelahanka", name: "Yelahanka Gaushala Trust", type: "gaushala", reg: "KA/GAU/2012/0078", contact: "Lakshmi Narayan", phone: "+91 90000 10006", email: "yelahanka@pawrescue.example", address: "Doddaballapur Road, Yelahanka, Bengaluru 560064", area: "Yelahanka, Hebbal, Jakkur", lat: 13.1007, lng: 77.5963, species: ["cow"], kennels: [40, 22], open24x7: true, verified: true },
  { id: "org-ecity", name: "Electronic City Snake and Wildlife Handlers", type: "snake_handler", reg: "KA/SNK/2022/0641", contact: "Naveen Murthy", phone: "+91 90000 10007", email: "ecity@pawrescue.example", address: "Phase 1, Electronic City, Bengaluru 560100", area: "Electronic City, Bommanahalli", lat: 12.8452, lng: 77.6602, species: ["snake", "other"], kennels: [4, 1], open24x7: false, verified: false },
  { id: "org-malleshwaram", name: "Malleshwaram Animal Care Society", type: "NGO", reg: "KA/ACS/2023/0712", contact: "Deepa Kulkarni", phone: "+91 90000 10008", email: "malleshwaram@pawrescue.example", address: "8th Cross, Malleshwaram, Bengaluru 560003", area: "Malleshwaram, Sadashivanagar, Rajajinagar", lat: 13.0035, lng: 77.5646, species: ["dog", "cat", "other"], kennels: [18, 6], open24x7: false, verified: false },
];

interface VolSeed {
  id: string;
  org: string;
  name: string;
  phone: string;
  area: string;
  lat: number;
  lng: number;
  skills: string[];
  animals: string[];
  vehicle: VolunteerRec["vehicle"];
  onShift: boolean;
  languages: string[];
  reliability: number;
}

const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const VOLUNTEER_SEEDS: VolSeed[] = [
  { id: "vol-rohan", org: "org-koramangala", name: "Rohan Gowda", phone: DEMO_VOLUNTEER_PHONE, area: "Koramangala", lat: 12.934, lng: 77.62, skills: ["first aid", "capture", "driving"], animals: ["dog", "cat"], vehicle: "car", onShift: true, languages: ["English", "Kannada", "Hindi"], reliability: 0.92 },
  { id: "vol-priya", org: "org-koramangala", name: "Priya Nair", phone: "+91 90000 20002", area: "Koramangala", lat: 12.938, lng: 77.63, skills: ["first aid", "fostering"], animals: ["cat", "bird"], vehicle: "bike", onShift: true, languages: ["English", "Hindi"], reliability: 0.88 },
  { id: "vol-arjun", org: "org-koramangala", name: "Arjun Reddy", phone: "+91 90000 20003", area: "BTM Layout", lat: 12.9166, lng: 77.6101, skills: ["capture", "driving", "medical"], animals: ["dog", "cat"], vehicle: "van", onShift: false, languages: ["English", "Hindi"], reliability: 0.8 },
  { id: "vol-imran", org: "org-indiranagar", name: "Imran Sheikh", phone: "+91 90000 20004", area: "Indiranagar", lat: 12.976, lng: 77.642, skills: ["capture", "driving"], animals: ["cow", "dog"], vehicle: "van", onShift: true, languages: ["English", "Hindi"], reliability: 0.9 },
  { id: "vol-meera", org: "org-indiranagar", name: "Meera Iyer", phone: "+91 90000 20005", area: "Domlur", lat: 12.9609, lng: 77.6387, skills: ["first aid"], animals: ["dog", "cat"], vehicle: "bike", onShift: true, languages: ["English", "Kannada"], reliability: 0.85 },
  { id: "vol-kavya", org: "org-jayanagar", name: "Kavya Shetty", phone: "+91 90000 20006", area: "Jayanagar", lat: 12.927, lng: 77.59, skills: ["first aid", "medical"], animals: ["bird", "dog", "cat"], vehicle: "bike", onShift: true, languages: ["English", "Kannada"], reliability: 0.95 },
  { id: "vol-anil", org: "org-jayanagar", name: "Anil Kumar", phone: "+91 90000 20007", area: "JP Nagar", lat: 12.9063, lng: 77.5857, skills: ["medical", "driving"], animals: ["dog", "cat", "bird"], vehicle: "car", onShift: false, languages: ["English", "Kannada", "Hindi"], reliability: 0.83 },
  { id: "vol-farah", org: "org-whitefield", name: "Farah Khan", phone: "+91 90000 20008", area: "Whitefield", lat: 12.97, lng: 77.748, skills: ["capture", "first aid"], animals: ["bird", "snake"], vehicle: "bike", onShift: true, languages: ["English", "Hindi"], reliability: 0.87 },
  { id: "vol-manjunath", org: "org-whitefield", name: "Manjunath S", phone: "+91 90000 20009", area: "Marathahalli", lat: 12.9591, lng: 77.6974, skills: ["driving", "first aid"], animals: ["bird", "other"], vehicle: "car", onShift: true, languages: ["Kannada", "English"], reliability: 0.78 },
  { id: "vol-suresh", org: "org-hsr", name: "Suresh Babu", phone: "+91 90000 20010", area: "HSR Layout", lat: 12.909, lng: 77.635, skills: ["capture", "driving"], animals: ["dog", "cat"], vehicle: "car", onShift: true, languages: ["English", "Kannada", "Hindi"], reliability: 0.9 },
  { id: "vol-deepa", org: "org-hsr", name: "Deepa Hegde", phone: "+91 90000 20011", area: "Bellandur", lat: 12.9279, lng: 77.6761, skills: ["first aid"], animals: ["dog", "cat"], vehicle: "bike", onShift: false, languages: ["English", "Kannada"], reliability: 0.82 },
  { id: "vol-ramesh", org: "org-yelahanka", name: "Ramesh Gowda", phone: "+91 90000 20012", area: "Yelahanka", lat: 13.098, lng: 77.596, skills: ["capture", "driving"], animals: ["cow"], vehicle: "van", onShift: true, languages: ["Kannada", "Hindi"], reliability: 0.86 },
  { id: "vol-naveen", org: "org-ecity", name: "Naveen Reddy", phone: "+91 90000 20013", area: "Electronic City", lat: 12.846, lng: 77.66, skills: ["capture"], animals: ["snake"], vehicle: "bike", onShift: true, languages: ["English", "Kannada"], reliability: 0.84 },
  { id: "vol-sneha", org: "org-malleshwaram", name: "Sneha Rao", phone: "+91 90000 20014", area: "Malleshwaram", lat: 13.002, lng: 77.566, skills: ["first aid"], animals: ["dog", "cat"], vehicle: "bike", onShift: true, languages: ["English", "Hindi"], reliability: 0.8 },
];

const VEHICLE: Record<VolunteerRec["vehicle"], Vehicle> = { none: "none", bike: "two-wheeler", car: "car", van: "pickup" };

interface EventSeed {
  min: number; // minutes ago
  text: string;
  by: string;
  internal?: boolean;
}

interface OfferSeed {
  org: string;
  offeredMin: number; // minutes ago it was offered
  windowMin: number; // how long the NGO had to answer
  state: Offer["state"];
  reason?: string;
  radius: number;
  manual?: boolean;
}

interface CaseSeed {
  n: number;
  species: Species;
  label: string;
  urgency: Urgency;
  confidence: number;
  parameters: string[];
  summary: string;
  firstAid: string;
  service: ServiceType;
  landmark: string;
  lat?: number;
  lng?: number;
  channel: Channel;
  minutesAgo: number;
  description: string;
  photo?: string;
  status: CaseStatus;
  offers?: OfferSeed[];
  radius?: number;
  acceptedBy?: string;
  volunteer?: string;
  volResponse?: "pending" | "accepted";
  tracking?: { startedSecAgo: number; etaMin: number };
  outcome?: "rescued" | "handed_to_vet";
  possibleDuplicateOf?: { caseId: string; distanceM: number };
  fake?: boolean;
  reporterContact?: string;
  events: EventSeed[];
}

const D = (n: number) => `c-${1000 + n}`;

const CASE_SEEDS: CaseSeed[] = [
  {
    n: 1, species: "dog", label: "Dog (adult, street)", urgency: "CRITICAL", confidence: 0.92,
    parameters: ["Vehicle strike reported", "Bleeding reported", "Cannot stand or move", "Near traffic"],
    summary: "Dog on the carriageway after a vehicle strike. Bleeding from a hind leg. Not standing. Heavy traffic nearby.",
    firstAid: "dog_injured", service: "vet_hospital", landmark: "Hosur Road, near Silk Board Junction", lat: 12.914, lng: 77.623,
    channel: "whatsapp", minutesAgo: 1.5, description: "Dog hit by a car on Hosur Road near Silk Board, bleeding badly, cannot stand", photo: "dog-hosur-road.jpg",
    status: "offered", radius: 5,
    offers: [
      { org: "org-hsr", offeredMin: 0.7, windowMin: 2, state: "pending", radius: 5 },
      { org: "org-koramangala", offeredMin: 0.7, windowMin: 2, state: "pending", radius: 5 },
      { org: "org-jayanagar", offeredMin: 0.7, windowMin: 2, state: "pending", radius: 5 },
    ],
    events: [
      { min: 1.5, text: "Report received", by: "Reporter" },
      { min: 1.4, text: "Triaged CRITICAL", by: "System" },
      { min: 1.3, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 0.7, text: "Offered to 3 nearby NGOs at once (CRITICAL, radius 5 km, 2 minute window)", by: "System", internal: true },
    ],
  },
  {
    n: 2, species: "cow", label: "Cow", urgency: "CRITICAL", confidence: 0.88,
    parameters: ["Cannot stand (reporter)", "On road or highway (reporter)"],
    summary: "Cow stuck in an open storm drain beside the road. Cannot climb out. A calf is standing nearby.",
    firstAid: "cow_down", service: "gaushala", landmark: "Outer Ring Road, near Bellandur", lat: 12.9279, lng: 77.6761,
    channel: "call", minutesAgo: 18, description: "Cow stuck in an open drain on the Outer Ring Road near Bellandur, cannot get out", photo: "cow-drain.jpg",
    status: "on_the_way", radius: 10, acceptedBy: "org-indiranagar", volunteer: "vol-imran", volResponse: "accepted",
    tracking: { startedSecAgo: 25, etaMin: 22 }, reporterContact: "+91 90000 30001",
    offers: [
      { org: "org-hsr", offeredMin: 17, windowMin: 2, state: "rejected", reason: "No vehicle that can lift a cow", radius: 5 },
      { org: "org-koramangala", offeredMin: 14.5, windowMin: 2, state: "timeout", radius: 10 },
      { org: "org-indiranagar", offeredMin: 12.4, windowMin: 2, state: "accepted", radius: 10 },
    ],
    events: [
      { min: 18, text: "Report received", by: "Reporter" },
      { min: 17.8, text: "Triaged CRITICAL", by: "System" },
      { min: 17.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 17, text: "Offered to the nearest NGO (CRITICAL, radius 5 km)", by: "System", internal: true },
      { min: 15, text: "HSR Street Dog Care rejected: no vehicle that can lift a cow", by: "HSR Street Dog Care", internal: true },
      { min: 14.5, text: "Widened the search to 10 km", by: "System", internal: true },
      { min: 12.5, text: "Koramangala Animal Rescue Trust did not respond in time", by: "System", internal: true },
      { min: 12, text: "Help found: accepted by Indiranagar Paws Foundation", by: "Indiranagar Paws Foundation" },
      { min: 9, text: "Volunteer assigned: Imran Sheikh", by: "Indiranagar Paws Foundation" },
      { min: 8, text: "Imran Sheikh accepted the task", by: "Imran Sheikh" },
      { min: 0.4, text: "On the way", by: "Imran Sheikh" },
    ],
  },
  {
    n: 3, species: "cat", label: "Cat (kitten)", urgency: "HIGH", confidence: 0.81,
    parameters: ["Young or alone, reported", "Injury or illness reported"],
    summary: "Kitten, about 4 weeks old, alone in a drain pipe behind a shop. Thin and crying. No mother seen for 2 hours.",
    firstAid: "kitten_alone", service: "vet_hospital", landmark: "4th Block, Koramangala", lat: 12.934, lng: 77.624,
    channel: "web", minutesAgo: 14, description: "Kitten alone in a drain in Koramangala 4th Block, thin and crying for hours", photo: "kitten-drain.jpg",
    status: "accepted", radius: 5, acceptedBy: "org-koramangala",
    offers: [{ org: "org-koramangala", offeredMin: 12, windowMin: 5, state: "accepted", radius: 5 }],
    events: [
      { min: 14, text: "Report received", by: "Reporter" },
      { min: 13.8, text: "Triaged HIGH", by: "System" },
      { min: 13.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 12.5, text: "Offered to the nearest NGO (HIGH, radius 5 km)", by: "System", internal: true },
      { min: 11, text: "Help found: accepted by Koramangala Animal Rescue Trust", by: "Koramangala Animal Rescue Trust" },
    ],
  },
  {
    n: 4, species: "bird", label: "Bird (black kite)", urgency: "HIGH", confidence: 0.82,
    parameters: ["Cannot fly (reporter)", "Tangled in string (reporter)"],
    summary: "Black kite on a terrace with one wing hanging low, tangled in kite string. Alert but not flying.",
    firstAid: "bird_injured", service: "wildlife", landmark: "Gandhi Bazaar, Basavanagudi", lat: 12.9416, lng: 77.5738,
    channel: "whatsapp", minutesAgo: 26, description: "Kite with wing down, tangled in manja on a terrace in Basavanagudi", photo: "kite-terrace.jpg",
    status: "volunteer_assigned", radius: 10, acceptedBy: "org-koramangala", volunteer: "vol-priya", volResponse: "pending",
    offers: [
      { org: "org-jayanagar", offeredMin: 24, windowMin: 5, state: "rejected", reason: "No bird handler on shift", radius: 5 },
      { org: "org-koramangala", offeredMin: 18, windowMin: 5, state: "accepted", radius: 5 },
    ],
    events: [
      { min: 26, text: "Report received", by: "Reporter" },
      { min: 25.8, text: "Triaged HIGH", by: "System" },
      { min: 25.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 25, text: "Offered to the nearest NGO (HIGH, radius 5 km)", by: "System", internal: true },
      { min: 20, text: "Jayanagar Pet Hospital rejected: no bird handler on shift", by: "Jayanagar Pet Hospital", internal: true },
      { min: 18, text: "Help found: accepted by Koramangala Animal Rescue Trust", by: "Koramangala Animal Rescue Trust" },
      { min: 2, text: "Volunteer assigned: Priya Nair", by: "Koramangala Animal Rescue Trust" },
    ],
  },
  {
    n: 5, species: "dog", label: "Dog (adult, street)", urgency: "HIGH", confidence: 0.84,
    parameters: ["Bleeding reported", "Injury or illness reported", "Near traffic"],
    summary: "Dog bleeding from a front paw on 100 Feet Road. Limping, still walking. Heavy traffic.",
    firstAid: "dog_injured", service: "vet_hospital", landmark: "100 Feet Road, Indiranagar", lat: 12.9716, lng: 77.6412,
    channel: "web", minutesAgo: 6, description: "Dog bleeding from its paw and limping badly on 100 Feet Road Indiranagar near traffic", photo: "dog-paw.jpg",
    status: "offered", radius: 5, reporterContact: "+91 90000 30002",
    offers: [
      { org: "org-koramangala", offeredMin: 5.5, windowMin: 5, state: "rejected", reason: "No volunteer free right now", radius: 5 },
      { org: "org-indiranagar", offeredMin: 2, windowMin: 5, state: "pending", radius: 5 },
    ],
    events: [
      { min: 6, text: "Report received", by: "Reporter" },
      { min: 5.8, text: "Triaged HIGH", by: "System" },
      { min: 5.6, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 5.5, text: "Offered to the nearest NGO (HIGH, radius 5 km)", by: "System", internal: true },
      { min: 2.5, text: "Koramangala Animal Rescue Trust rejected: no volunteer free right now", by: "Koramangala Animal Rescue Trust", internal: true },
      { min: 2, text: "Offered to Indiranagar Paws Foundation (5 minute window)", by: "System", internal: true },
    ],
  },
  {
    n: 6, species: "dog", label: "Dog (adult, street)", urgency: "WATCH", confidence: 0.79,
    parameters: ["Injury or illness reported"],
    summary: "Dog resting under a parked car, slight limp on the front left leg. Walks, eats and drinks.",
    firstAid: "dog_watch", service: "NGO", landmark: "27th Main, HSR Layout", lat: 12.9121, lng: 77.6446,
    channel: "whatsapp", minutesAgo: 95, description: "Dog resting under a parked car limping slightly but walking, HSR Layout", photo: "dog-limp.jpg",
    status: "rescued", radius: 5, acceptedBy: "org-hsr", volunteer: "vol-suresh", volResponse: "accepted", outcome: "rescued",
    tracking: { startedSecAgo: 80 * 60, etaMin: 9 },
    offers: [{ org: "org-hsr", offeredMin: 92, windowMin: 5, state: "accepted", radius: 5 }],
    events: [
      { min: 95, text: "Report received", by: "Reporter" },
      { min: 94.8, text: "Triaged WATCH", by: "System" },
      { min: 94.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 92, text: "Offered to the nearest NGO (WATCH, radius 5 km)", by: "System", internal: true },
      { min: 90, text: "Help found: accepted by HSR Street Dog Care", by: "HSR Street Dog Care" },
      { min: 88, text: "Volunteer assigned: Suresh Babu", by: "HSR Street Dog Care" },
      { min: 87, text: "Suresh Babu accepted the task", by: "Suresh Babu" },
      { min: 80, text: "On the way", by: "Suresh Babu" },
      { min: 70, text: "Arrived", by: "Suresh Babu" },
      { min: 55, text: "Rescued", by: "Suresh Babu" },
    ],
  },
  {
    n: 7, species: "dog", label: "Dog (puppies)", urgency: "WATCH", confidence: 0.77,
    parameters: ["Young or alone, reported"],
    summary: "Three puppies near a park gate, mother seen nearby earlier. Active and playing.",
    firstAid: "dog_watch", service: "NGO", landmark: "4th T Block, Jayanagar", lat: 12.9255, lng: 77.5938,
    channel: "web", minutesAgo: 32, description: "Three puppies near the park gate in Jayanagar, mother was nearby earlier, they look fine", photo: "puppies-park.jpg",
    status: "arrived", radius: 5, acceptedBy: "org-jayanagar", volunteer: "vol-kavya", volResponse: "accepted",
    tracking: { startedSecAgo: 4 * 60, etaMin: 6 },
    offers: [{ org: "org-jayanagar", offeredMin: 30, windowMin: 5, state: "accepted", radius: 5 }],
    events: [
      { min: 32, text: "Report received", by: "Reporter" },
      { min: 31.8, text: "Triaged WATCH", by: "System" },
      { min: 31.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 30, text: "Offered to the nearest NGO (WATCH, radius 5 km)", by: "System", internal: true },
      { min: 28, text: "Help found: accepted by Jayanagar Pet Hospital", by: "Jayanagar Pet Hospital" },
      { min: 12, text: "Volunteer assigned: Kavya Shetty", by: "Jayanagar Pet Hospital" },
      { min: 11, text: "Kavya Shetty accepted the task", by: "Kavya Shetty" },
      { min: 4, text: "On the way", by: "Kavya Shetty" },
      { min: 0.5, text: "Arrived", by: "Kavya Shetty" },
    ],
  },
  {
    n: 8, species: "other", label: "Animal (monkey)", urgency: "WATCH", confidence: 0.74,
    parameters: ["Injury or illness reported"],
    summary: "Monkey sitting on a roof, favouring one arm. Not aggressive. Residents are keeping a distance.",
    firstAid: "generic_watch", service: "wildlife", landmark: "8th Cross, Malleshwaram", lat: 13.003, lng: 77.565,
    channel: "call", minutesAgo: 55, description: "Monkey on a roof in Malleshwaram holding its arm, looks hurt but calm", photo: "monkey-roof.jpg",
    status: "unaccepted", radius: 20,
    offers: [
      { org: "org-indiranagar", offeredMin: 52, windowMin: 5, state: "rejected", reason: "Not equipped for monkeys", radius: 10 },
      { org: "org-koramangala", offeredMin: 46, windowMin: 5, state: "rejected", reason: "Wildlife case, no handler", radius: 10 },
      { org: "org-whitefield", offeredMin: 40, windowMin: 5, state: "rejected", reason: "Too far (17 km) for a WATCH case", radius: 20 },
      { org: "org-hsr", offeredMin: 34, windowMin: 5, state: "timeout", radius: 20 },
    ],
    events: [
      { min: 55, text: "Report received", by: "Reporter" },
      { min: 54.8, text: "Triaged WATCH", by: "System" },
      { min: 54.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 53, text: "Offered to the nearest NGO (WATCH, radius 5 km)", by: "System", internal: true },
      { min: 52, text: "Widened the search to 10 km", by: "System", internal: true },
      { min: 47, text: "Indiranagar Paws Foundation rejected: not equipped for monkeys", by: "Indiranagar Paws Foundation", internal: true },
      { min: 41, text: "Koramangala Animal Rescue Trust rejected: wildlife case, no handler", by: "Koramangala Animal Rescue Trust", internal: true },
      { min: 40.5, text: "Widened the search to 20 km", by: "System", internal: true },
      { min: 35, text: "Whitefield Wildlife Rescue rejected: too far (17 km) for a WATCH case", by: "Whitefield Wildlife Rescue", internal: true },
      { min: 29, text: "HSR Street Dog Care did not respond in time", by: "System", internal: true },
      { min: 29, text: "Rejected by all NGOs within 20 km: moved to the admin Unaccepted list", by: "System", internal: true },
    ],
  },
  {
    n: 9, species: "dog", label: "Dog (adult, collar)", urgency: "LOW", confidence: 0.9,
    parameters: ["Collar or harness seen (possible pet)"],
    summary: "Healthy dog with a red collar near a park. Possible match to a lost-pet listing from JP Nagar.",
    firstAid: "dog_watch", service: "NGO", landmark: "9th Block, Jayanagar", lat: 12.9283, lng: 77.5833,
    channel: "whatsapp", minutesAgo: 120, description: "Friendly healthy dog with a red collar wandering near the park in Jayanagar", photo: "dog-collar.jpg",
    status: "verified",
    events: [
      { min: 120, text: "Report received", by: "Reporter" },
      { min: 119.8, text: "Triaged LOW", by: "System" },
      { min: 119.5, text: "Silent check passed: Verified", by: "System", internal: true },
      { min: 119, text: "LOW urgency: handled by lost-pet matching, no NGO offer needed", by: "System", internal: true },
    ],
  },
  {
    n: 10, species: "dog", label: "Dog", urgency: "WATCH", confidence: 0.6,
    parameters: [],
    summary: "Dog. No clear injury cues reported. Reporter note: \"dog\"",
    firstAid: "dog_watch", service: "NGO", landmark: "Location not given",
    channel: "web", minutesAgo: 9, description: "dog",
    status: "under_review",
    events: [
      { min: 9, text: "Report received", by: "Reporter" },
      { min: 8.8, text: "Triaged WATCH", by: "System" },
      { min: 8.6, text: "Silent check scored Suspicious: waiting for an admin to review", by: "System", internal: true },
    ],
  },
  {
    n: 11, species: "cat", label: "Cat (kitten)", urgency: "HIGH", confidence: 0.8,
    parameters: ["Young or alone, reported", "Injury or illness reported"],
    summary: "Kitten crying near a drain pipe in Koramangala 4th Block. Possibly the same kitten as an open case.",
    firstAid: "kitten_alone", service: "vet_hospital", landmark: "4th Block, Koramangala", lat: 12.93405, lng: 77.62405,
    channel: "web", minutesAgo: 4, description: "Small kitten crying near the drain pipe in Koramangala 4th Block, thin",
    status: "under_review", possibleDuplicateOf: { caseId: D(3), distanceM: 5.6 },
    events: [
      { min: 4, text: "Report received", by: "Reporter" },
      { min: 3.8, text: "Triaged HIGH", by: "System" },
      { min: 3.7, text: `Possible duplicate of #${D(3)}: 5.6 m away, no photo comparison was possible`, by: "System", internal: true },
    ],
  },
  {
    n: 12, species: "other", label: "Animal (not identified)", urgency: "LOW", confidence: 0.55,
    parameters: [],
    summary: "Animal (not identified). No clear injury cues reported. Reporter note: \"lion eating a tractor in my kitchen lol\"",
    firstAid: "generic_watch", service: "NGO", landmark: "Location not given",
    channel: "web", minutesAgo: 70, description: "lion eating a tractor in my kitchen lol",
    status: "flagged_fake", fake: true,
    events: [
      { min: 70, text: "Report received", by: "Reporter" },
      { min: 69.8, text: "Triaged LOW", by: "System" },
      { min: 69.5, text: "Silent check scored Suspicious: waiting for an admin to review", by: "System", internal: true },
      { min: 60, text: "Flagged as fake by Admin", by: "Admin", internal: true },
    ],
  },
];

export interface SeedBundle {
  data: StoreData;
  notifications: Notification[];
  messages: Message[];
  myReports: string[]; // the demo citizen's own reports
}

export function buildSeed(nowMs: number): SeedBundle {
  const iso = (minAgo: number) => new Date(nowMs - minAgo * 60_000).toISOString();
  const isoIn = (minAhead: number) => new Date(nowMs + minAhead * 60_000).toISOString();
  const orgById = new Map(ORG_SEEDS.map((o) => [o.id, o]));
  const volById = new Map(VOLUNTEER_SEEDS.map((v) => [v.id, v]));

  const orgs: Org[] = ORG_SEEDS.map((o) => ({
    id: o.id,
    name: o.name,
    type: o.type,
    registrationNumber: o.reg,
    contactPerson: o.contact,
    phone: o.phone,
    email: o.email,
    address: o.address,
    serviceArea: o.area,
    lat: o.lat,
    lng: o.lng,
    species: o.species,
    kennels: { total: o.kennels[0], used: o.kennels[1] },
    open24x7: o.open24x7,
    salt: NGO_SALT,
    passwordHash: NGO_HASH,
    verified: o.verified,
    createdAt: iso(60 * 24 * 30),
  }));

  const volunteers: VolunteerRec[] = VOLUNTEER_SEEDS.map((v) => ({
    id: v.id,
    orgId: v.org,
    name: v.name,
    phone: v.phone,
    area: v.area,
    lat: v.lat,
    lng: v.lng,
    skills: v.skills,
    animals: v.animals,
    vehicle: v.vehicle,
    days: ALL_DAYS,
    from: "08:00",
    to: "20:00",
    languages: v.languages,
    onShift: v.onShift,
    reliability: v.reliability,
    salt: VOL_SALT,
    pinHash: VOL_HASH,
    createdAt: iso(60 * 24 * 20),
  }));

  const animals: Animal[] = [];
  const reports: Report[] = [];
  const cases: Case[] = [];

  for (const s of CASE_SEEDS) {
    const caseId = D(s.n);
    const animalId = `a-${1000 + s.n}`;
    const reportId = `r-${1000 + s.n}`;
    const created = iso(s.minutesAgo);

    const report: Report = {
      id: reportId,
      animalId,
      channel: s.channel,
      description: s.description,
      photoName: s.photo,
      location: { lat: s.lat, lng: s.lng, landmark: s.landmark },
      reporterContact: s.reporterContact,
      answers: {},
      createdAt: created,
    };
    const verification = verifyReport(report, { now: nowMs - s.minutesAgo * 60_000, reports, selfId: reportId });
    if (s.fake) verification.decision = { by: "Admin", decision: "fake", at: iso(60) };
    reports.push(report);

    const timeline: TimelineEvent[] = s.events.map((e) => ({ at: iso(e.min), event: e.text, by: e.by, internal: e.internal }));
    animals.push({
      id: animalId,
      species: s.species,
      label: s.label,
      identitySignals: s.parameters.some((p) => p.startsWith("Collar")) ? ["red collar"] : [],
      currentLocationType: "street",
      reportIds: [reportId],
      caseIds: [caseId],
      timeline,
    });

    const offers: Offer[] = (s.offers ?? []).map((o, i) => {
      const org = orgById.get(o.org)!;
      const decided = o.state !== "pending";
      return {
        id: `of-${s.n}-${i}`,
        orgId: o.org,
        offeredAt: iso(o.offeredMin),
        expiresAt: isoIn(o.windowMin - o.offeredMin),
        state: o.state,
        radiusKm: o.radius,
        distanceKm: s.lat !== undefined && s.lng !== undefined ? Math.round(distanceKm(s.lat, s.lng, org.lat, org.lng) * 10) / 10 : undefined,
        reason: o.reason,
        decidedAt: decided ? iso(Math.max(0, o.offeredMin - o.windowMin / 2)) : undefined,
        manual: o.manual,
      };
    });

    const vol = s.volunteer ? volById.get(s.volunteer) : undefined;
    const c: Case = {
      id: caseId,
      animalId,
      reportIds: [reportId],
      species: s.species,
      label: s.label,
      urgency: s.urgency,
      confidence: s.confidence,
      parameters: s.parameters,
      summary: s.summary,
      firstAidScriptId: s.firstAid,
      serviceType: s.service,
      landmark: s.landmark,
      lat: s.lat,
      lng: s.lng,
      verification,
      possibleDuplicateOf: s.possibleDuplicateOf,
      needsHumanConfirm: s.confidence < 0.75,
      status: s.status,
      offers,
      offerRadiusKm: s.radius,
      acceptedByOrgId: s.acceptedBy,
      rescuer: vol ? { id: vol.id, name: vol.name, vehicle: VEHICLE[vol.vehicle], phone: vol.phone } : undefined,
      volunteerResponse: s.volResponse,
      outcome: s.outcome,
      createdAt: created,
      updatedAt: iso(Math.max(0, s.minutesAgo - 1)),
    };
    if (vol && s.tracking) {
      c.startLat = vol.lat;
      c.startLng = vol.lng;
      c.acceptedAt = new Date(nowMs - s.tracking.startedSecAgo * 1000).toISOString();
      c.etaMinutes = s.tracking.etaMin;
      c.etaSeconds = s.tracking.etaMin * 60;
    }
    cases.push(c);
  }

  // ---- Notifications (each audience sees only its own) ----
  const n = (min: number, read: boolean, x: Omit<Notification, "id" | "createdAt" | "read">, i: number): Notification => ({
    ...x,
    id: `n-seed-${i}`,
    createdAt: iso(min),
    read,
  });
  const rescuer = volById.get("vol-imran")!;
  const notifications: Notification[] = [
    // NGOs
    n(0.7, false, { audience: "ngo", recipientId: "org-hsr", caseId: D(1), type: "offer_received", title: "New CRITICAL case near you", body: "Dog hit by a vehicle, Hosur Road near Silk Board Junction. 1.7 km away. First NGO to accept gets it. Answer within 2 minutes." }, 1),
    n(0.7, false, { audience: "ngo", recipientId: "org-koramangala", caseId: D(1), type: "offer_received", title: "New CRITICAL case near you", body: "Dog hit by a vehicle, Hosur Road near Silk Board Junction. 2.4 km away. First NGO to accept gets it. Answer within 2 minutes." }, 2),
    n(0.7, false, { audience: "ngo", recipientId: "org-jayanagar", caseId: D(1), type: "offer_received", title: "New CRITICAL case near you", body: "Dog hit by a vehicle, Hosur Road near Silk Board Junction. 3.3 km away. First NGO to accept gets it. Answer within 2 minutes." }, 3),
    n(2, false, { audience: "ngo", recipientId: "org-indiranagar", caseId: D(5), type: "offer_received", title: "New HIGH case near you", body: "Dog bleeding from a paw, 100 Feet Road, Indiranagar. 0.7 km away. Answer within 5 minutes." }, 4),
    n(12, true, { audience: "ngo", recipientId: "org-koramangala", caseId: D(3), type: "case_update", title: "You accepted a case", body: "Kitten alone in a drain, 4th Block Koramangala. Assign one of your volunteers." }, 5),
    n(2, false, { audience: "ngo", recipientId: "org-koramangala", caseId: D(4), type: "case_update", title: "Volunteer assigned", body: "Priya Nair was assigned to the kite case in Basavanagudi. Waiting for her to accept." }, 6),
    n(8, true, { audience: "ngo", recipientId: "org-indiranagar", caseId: D(2), type: "volunteer_accepted", title: "Imran Sheikh accepted", body: "Cow in an open drain near Bellandur. He is on the way." }, 7),
    // Volunteers
    n(2, false, { audience: "volunteer", recipientId: "vol-priya", caseId: D(4), type: "volunteer_task", title: "New task", body: "Kite tangled in manja, Gandhi Bazaar, Basavanagudi. Accept or decline." }, 8),
    n(9, true, { audience: "volunteer", recipientId: "vol-imran", caseId: D(2), type: "volunteer_task", title: "New task", body: "Cow stuck in an open drain, Outer Ring Road near Bellandur. Accept or decline." }, 9),
    // Admin
    n(1, false, { audience: "admin", caseId: D(1), type: "new_case", title: "New CRITICAL case: Dog (adult, street)", body: "Hosur Road, near Silk Board Junction. Offered to 3 NGOs." }, 10),
    n(29, false, { audience: "admin", caseId: D(8), type: "unaccepted", title: "Unaccepted: Animal (monkey)", body: "8th Cross, Malleshwaram. Rejected by every NGO within 20 km. Widen the radius or route it by hand." }, 11),
    n(9, false, { audience: "admin", caseId: D(10), type: "under_review", title: "Needs review", body: "A one-word report with no photo or location scored Suspicious. Mark it genuine or flag it as fake." }, 12),
    n(4, false, { audience: "admin", caseId: D(11), type: "possible_duplicate", title: `Possible duplicate of #${D(3)}`, body: "5.6 m from an open case, and the photo could not be compared. Confirm or dismiss." }, 13),
    n(60, true, { audience: "admin", caseId: D(12), type: "flagged", title: "Case flagged as fake", body: "A prank report was flagged and hidden." }, 14),
    // Citizen (visible to this demo device, which owns reports 2 and 5)
    n(20, true, { audience: "citizen", caseId: D(2), type: "received", title: "Report received", body: "We have your report and are checking it now." }, 15),
    n(12, true, { audience: "citizen", caseId: D(2), type: "help_found", title: "Help found: Indiranagar Paws Foundation", body: "A rescue NGO accepted your report and is arranging a volunteer." }, 16),
    n(8, true, { audience: "citizen", caseId: D(2), type: "rescuer_assigned", title: "Rescuer assigned", body: `${rescuer.name} is on the way. Vehicle: Pickup. Call: ${rescuer.phone}. ETA 22 min.`, callPhone: rescuer.phone }, 17),
    n(0.4, false, { audience: "citizen", caseId: D(2), type: "on_the_way", title: "On the way", body: `Live ETA 22 min. Watch ${rescuer.name} on the map.` }, 18),
    n(6, true, { audience: "citizen", caseId: D(5), type: "received", title: "Report received", body: "We have your report and are checking it now." }, 19),
    n(5, false, { audience: "citizen", caseId: D(5), type: "triaged", title: "Checked: HIGH", body: "Follow the first-aid steps while help is arranged." }, 20),
  ];

  const messages: Message[] = [
    { id: "m-seed-1", caseId: D(2), from: "citizen", name: "Reporter", text: "The cow is near the left side of the road, the drain is behind a blue shop.", createdAt: iso(5) },
    { id: "m-seed-2", caseId: D(2), from: "volunteer", name: rescuer.name, text: "Got it, I can see the blue shop on the map. About 20 minutes away with the pickup.", createdAt: iso(3.5) },
  ];

  return { data: { animals, reports, cases, orgs, volunteers }, notifications, messages, myReports: [`r-${1002}`, `r-${1005}`] };
}
