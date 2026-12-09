import type { Urgency } from "./types";

// Pin colours for the org overview map and its legend.
export const URGENCY_COLOR: Record<Urgency, string> = {
  CRITICAL: "#C2514E",
  HIGH: "#C98A3D",
  WATCH: "#7C8FA6",
  LOW: "#6B6B6B",
};
