import { useNow } from "./useNow";
import type { Case } from "./types";

// Live volunteer tracking, computed from elapsed time. Nothing here is stored or ticked in the store:
// the case keeps the start point, when the volunteer set off, and the ETA. The position is derived
// on render.

export const DEMO_TRAVEL_MS = 60_000; // the real ETA is shown as text, the marker travels in 60 s

export interface RescuerPosition {
  lat: number;
  lng: number;
  progress: number; // 0 at start, 1 at the case
  etaMinutes: number; // remaining real-time ETA, shrinking as the marker travels
}

export function rescuerPosition(c: Case, nowMs: number): RescuerPosition | null {
  if (
    !c.rescuer ||
    !c.acceptedAt ||
    c.etaSeconds === undefined ||
    c.startLat === undefined ||
    c.startLng === undefined ||
    c.lat === undefined ||
    c.lng === undefined
  ) {
    return null;
  }
  const elapsed = nowMs - new Date(c.acceptedAt).getTime();
  const progress = Math.min(1, Math.max(0, elapsed / DEMO_TRAVEL_MS));
  return {
    lat: c.startLat + (c.lat - c.startLat) * progress,
    lng: c.startLng + (c.lng - c.startLng) * progress,
    progress,
    etaMinutes: Math.ceil((c.etaSeconds * (1 - progress)) / 60),
  };
}

// Convenience hook: position for a case, ticking every `ms` (null before the first client tick).
export function useRescuerPosition(c: Case, ms = 500): RescuerPosition | null {
  const now = useNow(ms);
  return now === null ? null : rescuerPosition(c, now);
}
