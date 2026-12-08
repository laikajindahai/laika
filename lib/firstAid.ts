import type { Species } from "./types";

// Allow-listed first-aid scripts (PRD 7, 37). The AI selects an id; it never writes medical text.
// Placeholder wording for the demo. A real launch needs vet review of every script.

export interface FirstAidScript {
  id: string;
  species: Species | "any";
  title: string;
  steps: string[]; // short, one action each
  avoid: string; // one clear "do not"
}

export const firstAidScripts: FirstAidScript[] = [
  {
    id: "dog_injured",
    species: "dog",
    title: "Injured dog",
    steps: [
      "Stay calm. Keep clear of its head, injured dogs may bite.",
      "Move it only if it is in traffic. Slide a blanket or board under it.",
      "Press a clean cloth gently on any bleeding.",
      "Keep it warm and quiet.",
    ],
    avoid: "No food or water.",
  },
  {
    id: "dog_watch",
    species: "dog",
    title: "Dog that may be fine",
    steps: [
      "Give it space and leave water nearby.",
      "Take a short video of it walking.",
      "Check again in 3 hours.",
    ],
    avoid: "Do not chase or corner it.",
  },
  {
    id: "cat_injured",
    species: "cat",
    title: "Injured cat",
    steps: [
      "Cover it with a towel, then lift it into a box or carrier.",
      "Keep it in a dark, quiet place.",
      "Press a clean cloth on any bleeding.",
    ],
    avoid: "No food or water. Do not hold it tightly.",
  },
  {
    id: "kitten_alone",
    species: "cat",
    title: "Kitten alone",
    steps: [
      "Wait nearby for 2 hours. The mother may return.",
      "If cold, wrap it in a soft cloth with a warm bottle inside.",
      "Keep it in a quiet box.",
    ],
    avoid: "Do not feed cow's milk.",
  },
  {
    id: "cow_down",
    species: "cow",
    title: "Cow or large animal down",
    steps: [
      "Mark the spot so vehicles slow down.",
      "Keep people back and noise low.",
      "Share the road name and a nearby landmark.",
    ],
    avoid: "Do not approach from behind. Do not force it to stand.",
  },
  {
    id: "bird_injured",
    species: "bird",
    title: "Injured bird",
    steps: [
      "Cover it gently with a light cloth.",
      "Place it in a ventilated box in a dark, quiet spot.",
      "Handle it as little as possible.",
    ],
    avoid: "No food or water. Do not pull tangled string from skin.",
  },
  {
    id: "snake_sighting",
    species: "snake",
    title: "Snake sighting",
    steps: [
      "Move people and pets away. Keep 3 metres distance.",
      "Keep it in sight from a safe place.",
      "Take a photo from far away.",
    ],
    avoid: "Do not touch, chase or kill it.",
  },
  {
    id: "bite_wash",
    species: "any",
    title: "Bitten by an animal",
    steps: [
      "Wash the wound with soap and running water for 10 to 15 minutes.",
      "Go to the nearest clinic today for anti-rabies advice.",
      "Note where the animal is.",
    ],
    avoid: "Do not approach the animal again.",
  },
  {
    id: "dead_animal",
    species: "any",
    title: "Dead animal",
    steps: [
      "Keep people and pets away.",
      "Share the exact spot so the municipality can collect it.",
      "Wash your hands well if you touched anything.",
    ],
    avoid: "Do not touch it without gloves.",
  },
  {
    id: "cruelty_evidence",
    species: "any",
    title: "Suspected cruelty",
    steps: [
      "Stay safe. Do not confront anyone.",
      "Take photos or video with time and place visible.",
      "Keep the animal calm and do not move it unless it is in danger.",
    ],
    avoid: "Do not delete anything. Keep the original files.",
  },
  {
    id: "generic_injured",
    species: "any",
    title: "Injured animal",
    steps: [
      "Keep yourself safe and keep your distance.",
      "Keep the animal quiet and warm if you can.",
      "Share exact location and keep your phone on.",
    ],
    avoid: "No food or water. Do not move it unless in danger.",
  },
  {
    id: "generic_watch",
    species: "any",
    title: "Animal that may be fine",
    steps: ["Give it space.", "Send a photo again in 3 hours.", "Call back if it gets worse."],
    avoid: "Do not crowd or chase it.",
  },
];

export function getScript(id: string): FirstAidScript {
  return firstAidScripts.find((s) => s.id === id) ?? firstAidScripts.find((s) => s.id === "generic_injured")!;
}

export function scriptsForSpecies(species: Species): FirstAidScript[] {
  return firstAidScripts.filter((s) => s.species === species || s.species === "any");
}
