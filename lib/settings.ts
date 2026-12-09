import { createListStore } from "./localList";

// Matching settings, set by the platform admin (kept in this browser, like the rest of the demo).
export interface Settings {
  radiusSteps: number[]; // search radius in km, widened one step at a time
  timeoutMin: number; // how long one NGO has to answer an offer
  criticalTimeoutMin: number; // shorter window for CRITICAL cases
  criticalParallel: number; // CRITICAL cases are offered to this many NGOs at once
  useAi?: boolean; // ask Gemini for follow-up questions and an advisory assessment (default on)
}

export const DEFAULT_SETTINGS: Settings = {
  radiusSteps: [5, 10, 20],
  timeoutMin: 5,
  criticalTimeoutMin: 2,
  criticalParallel: 3,
  useAi: true,
};

const store = createListStore<Settings>("platformSettings");

export function getSettings(): Settings {
  const saved = store.read()[0];
  return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
}

export function saveSettings(s: Settings): void {
  store.write([s]);
}

export function resetSettings(): void {
  store.write([]);
}

export function useSettings(): Settings {
  const list = store.useList();
  return list[0] ? { ...DEFAULT_SETTINGS, ...list[0] } : DEFAULT_SETTINGS;
}
