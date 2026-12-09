import type { Vehicle, Volunteer, VolunteerRec } from "./types";

// Options for volunteer registration, and the view of a volunteer that the allocator works with.

export const SKILL_OPTIONS = ["first aid", "capture", "driving", "fostering", "medical"] as const;
export const ANIMAL_OPTIONS = ["dog", "cat", "cow", "bird", "snake"] as const;
export const VEHICLE_OPTIONS = [
  { value: "none", label: "None" },
  { value: "bike", label: "Bike" },
  { value: "car", label: "Car" },
  { value: "van", label: "Van" },
] as const;
export const DAY_OPTIONS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const LANGUAGE_OPTIONS = ["English", "Hindi", "Kannada", "Tamil", "Telugu", "Malayalam"] as const;

export const VEHICLE_OF: Record<VolunteerRec["vehicle"], Vehicle> = {
  none: "none",
  bike: "two-wheeler",
  car: "car",
  van: "pickup",
};

// Species skills come from the animals they handle. Anyone with first aid or medical skills can also
// help as a general responder.
export function volunteerView(v: VolunteerRec): Volunteer {
  const general = v.skills.includes("first aid") || v.skills.includes("medical");
  return {
    id: v.id,
    orgId: v.orgId,
    name: v.name,
    skills: [...v.animals, ...(general ? ["general"] : [])],
    vehicle: VEHICLE_OF[v.vehicle],
    onShift: v.onShift && v.approval !== "pending",
    reliability: v.reliability,
    lat: v.lat,
    lng: v.lng,
    phone: v.phone,
  };
}
