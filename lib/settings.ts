import type { Urgency } from "./types";

// How offers are released for each urgency. first and second are counts (0 = everyone left); the
// second wave goes out delayMin after the first, and after that the rest go all at once or one at a time.
export interface Tier {
  first: number;
  second: number;
  delayMin: number;
  thereafter: "all" | "one";
}

// Matching settings, set by the platform admin (one row in the Supabase `settings` table).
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

// Saved settings laid over the defaults, so a missing key never breaks dispatch.
export function mergeSettings(saved: Partial<Settings> | null | undefined): Settings {
  return saved && Object.keys(saved).length > 0
    ? { ...DEFAULT_SETTINGS, ...saved, tiers: { ...DEFAULT_SETTINGS.tiers, ...saved.tiers } }
    : DEFAULT_SETTINGS;
}
