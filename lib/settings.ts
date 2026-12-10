import { createListStore } from "./localList";
import { action } from "./backend";
import type { Urgency } from "./types";

// How offers are released for each urgency. first and second are counts (0 = everyone left); the
// second wave goes out delayMin after the first, and after that the rest go all at once or one at a time.
export interface Tier {
  first: number;
  second: number;
  delayMin: number;
  thereafter: "all" | "one";
}

// Matching settings, set by the platform admin (kept in this browser, like the rest of the demo).
export interface Settings {
  radiusSteps: number[]; // search radius in km, widened one step at a time
  timeoutMin: number; // how long one NGO has to answer an offer
  criticalTimeoutMin: number; // shorter window for CRITICAL cases
  criticalParallel: number; // CRITICAL cases are offered to this many NGOs at once
  tiers: Record<Urgency, Tier>;
  useAi?: boolean; // ask Gemini for follow-up questions and an advisory assessment (default on)
}

export const DEFAULT_SETTINGS: Settings = {
  radiusSteps: [5, 10, 20],
  timeoutMin: 5,
  criticalTimeoutMin: 2,
  criticalParallel: 3,
  tiers: {
    CRITICAL: { first: 0, second: 0, delayMin: 0, thereafter: "all" },
    HIGH: { first: 3, second: 0, delayMin: 2, thereafter: "all" },
    WATCH: { first: 2, second: 2, delayMin: 3, thereafter: "all" },
    LOW: { first: 1, second: 1, delayMin: 5, thereafter: "one" },
  },
  useAi: true,
};

const store = createListStore<Settings>("platformSettings");

export function getSettings(): Settings {
  const saved = store.read()[0];
  return saved ? { ...DEFAULT_SETTINGS, ...saved, tiers: { ...DEFAULT_SETTINGS.tiers, ...saved.tiers } } : DEFAULT_SETTINGS;
}

export function saveSettingsImpl(s: Settings): void {
  store.write([s]);
}

export function resetSettingsImpl(): void {
  store.write([]);
}

export function useSettings(): Settings {
  const list = store.useList();
  return list[0] ? { ...DEFAULT_SETTINGS, ...list[0], tiers: { ...DEFAULT_SETTINGS.tiers, ...list[0].tiers } } : DEFAULT_SETTINGS;
}

// Changes to shared data run on the server (see lib/backend.ts).
export const saveSettings = action("saveSettings", saveSettingsImpl);
export const resetSettings = action("resetSettings", resetSettingsImpl);
