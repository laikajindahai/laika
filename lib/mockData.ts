import { matchService } from "./routing";
import { verifyReport } from "./verify";
import { SPECIES_LABEL } from "./triage";
import type {
  Animal,
  Case,
  CaseStatus,
  Channel,
  Report,
  ServiceType,
  Species,
  StoreData,
  Urgency,
  Volunteer,
} from "./types";

interface SeedRow {
  species: Species;
  label: string;
  urgency: Urgency;
  confidence: number;
  parameters: string[];
  summary: string;
  firstAidScriptId: string;
  serviceType: ServiceType;
  landmark: string;
  lat: number;
  lng: number;
  channel: Channel;
  minutesAgo: number;
  status: CaseStatus;
  description: string;
  photoName?: string; // seeded reports without one score lower on verification
}

// 6 seeded Bengaluru cases, mixed urgency.
const seedRows: SeedRow[] = [
  {
    species: "dog",
    label: "Dog (adult, street)",
    urgency: "CRITICAL",
    confidence: 0.92,
    parameters: ["Vehicle strike reported", "Bleeding reported", "Cannot stand or move", "Near traffic"],
    summary:
      "Dog on the carriageway after a vehicle strike. Bleeding from a hind leg. Not standing. Heavy traffic nearby.",
    firstAidScriptId: "dog_injured",
    serviceType: "vet_hospital",
    landmark: "Silk Board Junction, HSR Layout",
    lat: 12.9177,
    lng: 77.6233,
    channel: "whatsapp",
    minutesAgo: 3,
    status: "triaged",
    description: "Dog hit by a car near Silk Board, bleeding, cannot stand",
    photoName: "dog-road.jpg",
  },
  {
    species: "cow",
    label: "Cow",
    urgency: "CRITICAL",
    confidence: 0.88,
    parameters: ["Cannot stand (reporter)", "On road or highway (reporter)"],
    summary: "Cow down on the Hosur Road service lane after a collision. Cannot rise. No owner visible.",
    firstAidScriptId: "cow_down",
    serviceType: "gaushala",
    landmark: "Hosur Road, near Electronic City flyover",
    lat: 12.8452,
    lng: 77.6602,
    channel: "call",
    minutesAgo: 9,
    status: "dispatching",
    description: "Cow down on Hosur Road after collision",
    photoName: "cow-road.jpg",
  },
  {
    species: "cat",
    label: "Cat (kitten)",
    urgency: "HIGH",
    confidence: 0.81,
    parameters: ["Young or alone, reported", "Injury or illness reported"],
    summary: "Kitten, about 4 weeks old, alone in a drain pipe behind a shop. Thin, crying. No mother seen for 2 hours.",
    firstAidScriptId: "kitten_alone",
    serviceType: "vet_hospital",
    landmark: "4th Block, Koramangala",
    lat: 12.9352,
    lng: 77.6245,
    channel: "web",
    minutesAgo: 22,
    status: "triaged",
    description: "Kitten alone in a drain, thin and crying",
    photoName: "kitten-drain.jpg",
  },
  {
    species: "bird",
    label: "Bird (black kite)",
    urgency: "HIGH",
    confidence: 0.68,
    parameters: ["Cannot fly (reporter)", "Tangled in string (reporter)"],
    summary: "Black kite on a terrace, one wing low, tangled in kite string. Alert but not flying.",
    firstAidScriptId: "bird_injured",
    serviceType: "wildlife",
    landmark: "Basavanagudi",
    lat: 12.9416,
    lng: 77.5738,
    channel: "whatsapp",
    minutesAgo: 41,
    status: "triaged",
    description: "Kite with wing down, tangled in manja on terrace",
  },
  {
    species: "dog",
    label: "Dog (adult, street)",
    urgency: "WATCH",
    confidence: 0.79,
    parameters: ["Injury or illness reported"],
    summary: "Dog resting under a parked car, slight limp on the front left leg. Walks, eats and drinks.",
    firstAidScriptId: "dog_watch",
    serviceType: "NGO",
    landmark: "Indiranagar 12th Main",
    lat: 12.9784,
    lng: 77.6408,
    channel: "whatsapp",
    minutesAgo: 75,
    status: "triaged",
    description: "Dog resting under a car, limping slightly, friendly",
    photoName: "dog-limp.jpg",
  },
  {
    species: "dog",
    label: "Dog (adult, collar)",
    urgency: "LOW",
    confidence: 0.9,
    parameters: ["Collar or harness seen (possible pet)"],
    summary: "Healthy dog with a red collar near a park. Possible match to a lost-pet listing from JP Nagar.",
    firstAidScriptId: "dog_watch",
    serviceType: "NGO",
    landmark: "Jayanagar 4th T Block",
    lat: 12.925,
    lng: 77.5938,
    channel: "missed-call",
    minutesAgo: 130,
    status: "triaged",
    description: "Dog with red collar",
  },
];

// Build the seeded store. `nowMs` is passed in so this stays pure and only runs on the client.
export function buildSeed(nowMs: number): StoreData {
  const animals: Animal[] = [];
  const reports: Report[] = [];
  const cases: Case[] = [];

  seedRows.forEach((r, i) => {
    const n = i + 1;
    const at = new Date(nowMs - r.minutesAgo * 60_000).toISOString();
    const animalId = `a-${1000 + n}`;
    const reportId = `r-${1000 + n}`;
    const caseId = `c-${1000 + n}`;
    animals.push({
      id: animalId,
      species: r.species,
      label: r.label || SPECIES_LABEL[r.species],
      identitySignals: r.parameters.some((p) => p.startsWith("Collar")) ? ["red collar"] : [],
      currentLocationType: "street",
      reportIds: [reportId],
      caseIds: [caseId],
      timeline: [{ at, event: "First reported" }],
    });
    const report: Report = {
      id: reportId,
      animalId,
      channel: r.channel,
      description: r.description,
      photoName: r.photoName,
      location: { lat: r.lat, lng: r.lng, landmark: r.landmark },
      answers: {},
      createdAt: at,
    };
    const verification = verifyReport(report, { now: nowMs - r.minutesAgo * 60_000, reports, selfId: reportId });
    reports.push(report);
    const match = matchService(r.serviceType, { lat: r.lat, lng: r.lng, landmark: r.landmark });
    cases.push({
      id: caseId,
      animalId,
      reportIds: [reportId],
      species: r.species,
      label: r.label,
      urgency: r.urgency,
      confidence: r.confidence,
      parameters: r.parameters,
      summary: r.summary,
      firstAidScriptId: r.firstAidScriptId,
      serviceType: r.serviceType,
      assignedContactId: match.contact.id,
      serviceDistanceKm: match.distanceKm,
      verification,
      landmark: r.landmark,
      lat: r.lat,
      lng: r.lng,
      needsHumanConfirm: r.confidence < 0.75,
      status: r.status,
      createdAt: at,
      updatedAt: at,
    });
  });

  return { animals, reports, cases };
}

// 4 seeded rescuers for the dispatch ladder. `reliability` is private: matching only, never shown.
export const seedVolunteers: Volunteer[] = [
  { id: "v1", name: "Ravi", skills: ["dog", "cat", "general"], vehicle: "car", onShift: true, reliability: 0.9, distanceKm: 1.8, phone: "+91 90000 00001" },
  { id: "v2", name: "Meena", skills: ["dog", "cat", "bird", "general"], vehicle: "two-wheeler", onShift: true, reliability: 0.95, distanceKm: 2.6, phone: "+91 90000 00002" },
  { id: "v3", name: "Suresh", skills: ["cow", "dog", "large_animal"], vehicle: "pickup", onShift: true, reliability: 0.8, distanceKm: 5.5, phone: "+91 90000 00003" },
  { id: "v4", name: "Farah", skills: ["snake", "bird", "general"], vehicle: "two-wheeler", onShift: false, reliability: 0.85, distanceKm: 1.2, phone: "+91 90000 00004" },
];
