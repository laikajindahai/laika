import { useNow } from "./useNow";
import type { Case } from "./types";

// Live rescuer tracking, computed from elapsed time. Nothing here is stored or ticked in the store:
// the case keeps start point, acceptedAt and etaSeconds, and the position is derived on render.

export const DEMO_TRAVEL_MS = 60_000; // the real ETA is shown as text, the marker travels in 60 s

// Where a rescuer sets off from: `km` away from the case, on a fixed bearing per rescuer.
const BEARING: Record<string, number> = { v1: 215, v2: 300, v3: 130, v4: 25 };

export function startPoint(rescuerId: string, km: number, lat: number, lng: number): { lat: number; lng: number } {
  const brg = ((BEARING[rescuerId] ?? 180) * Math.PI) / 180;
  const dLat = (km * Math.cos(brg)) / 111.32;
  const dLng = (km * Math.sin(brg)) / (111.32 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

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
