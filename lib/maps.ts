import type { Urgency } from "./types";

// Pin colours for the org overview map and its legend.
export const URGENCY_COLOR: Record<Urgency, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#f97316",
  WATCH: "#0284c7",
  LOW: "#a8a29e",
};
