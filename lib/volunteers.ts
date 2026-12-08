import { createListStore } from "./localList";
import { seedVolunteers } from "./mockData";
import type { Vehicle, Volunteer } from "./types";

// Registered volunteers, kept in this browser only (localStorage "volunteers").

export const SKILL_OPTIONS = ["first aid", "capture", "driving", "fostering", "medical"] as const;
export const VEHICLE_OPTIONS = [
  { value: "none", label: "None" },
  { value: "bike", label: "Bike" },
  { value: "car", label: "Car" },
  { value: "van", label: "Van" },
] as const;
export const DAY_OPTIONS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const LANGUAGE_OPTIONS = ["English", "Hindi", "Kannada", "Tamil", "Telugu", "Malayalam"] as const;

export interface RegisteredVolunteer {
  id: string;
  name: string;
  phone: string;
  area: string; // area or pin code
  skills: string[];
  vehicle: "none" | "bike" | "car" | "van";
  days: string[];
  from: string; // "HH:MM"
  to: string;
  languages: string[];
  onShift: boolean;
  createdAt: string;
}

const store = createListStore<RegisteredVolunteer>("volunteers");

export const useRegisteredVolunteers = store.useList;
export const getRegisteredVolunteers = store.read;

export function registerVolunteer(input: Omit<RegisteredVolunteer, "id" | "onShift" | "createdAt">): RegisteredVolunteer {
  const v: RegisteredVolunteer = {
    ...input,
    id: `rv-${Date.now().toString(36)}`,
    onShift: true, // new volunteers join the dispatch pool on shift
    createdAt: new Date().toISOString(),
  };
  store.write([...store.read(), v]);
  return v;
}

export function setVolunteerOnShift(id: string, onShift: boolean): void {
  store.write(store.read().map((v) => (v.id === id ? { ...v, onShift } : v)));
}

const VEHICLE_MAP: Record<RegisteredVolunteer["vehicle"], Vehicle> = {
  none: "none",
  bike: "two-wheeler",
  car: "car",
  van: "pickup",
};

// Registered volunteers join the ladder as general responders. Distance and reliability are not
// known yet, so they get neutral defaults (reliability is private and only nudges the order).
export function toDispatchVolunteer(v: RegisteredVolunteer): Volunteer {
  const skills = ["general"];
  if (v.skills.includes("capture")) skills.push("dog", "cat");
  return {
    id: v.id,
    name: v.name,
    skills,
    vehicle: VEHICLE_MAP[v.vehicle],
    onShift: v.onShift,
    reliability: 0.7,
    distanceKm: 3,
    phone: v.phone,
  };
}

// The dispatch pool: the 4 seeded rescuers plus everyone who registered.
export function allVolunteers(registered: RegisteredVolunteer[] = store.read()): Volunteer[] {
  return [...seedVolunteers, ...registered.map(toDispatchVolunteer)];
}
