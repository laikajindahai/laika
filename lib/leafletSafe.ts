import type { Map as LeafletMap } from "leaflet";

export type LatLng = [number, number];

export const BENGALURU: LatLng = [12.9716, 77.5946];

export function isFinitePoint(p: unknown): p is LatLng {
  return Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

// Keeps only cases that have usable numeric coordinates.
export function finitePoints<T extends { lat?: number; lng?: number }>(items: T[]): T[] {
  return items.filter((i) => Number.isFinite(i.lat) && Number.isFinite(i.lng));
}

// A Leaflet map that was removed (unmount, Strict Mode double mount, navigation) has no map pane.
// Calling setView or fitBounds on it throws "reading '_leaflet_pos'".
function isAlive(map: LeafletMap): boolean {
  const m = map as unknown as { _mapPane?: unknown; _loaded?: boolean };
  return Boolean(m._mapPane) && Boolean(map.getContainer()?.isConnected);
}

// Runs `fn` once the map is ready, mounted and has a real size. Never throws. Returns a cancel
// function that must be called from the effect cleanup, after which the map is never touched again.
export function whenMapSafe(map: LeafletMap, fn: (m: LeafletMap) => void): () => void {
  let cancelled = false;
  let raf = 0;
  let tries = 0;

  const step = () => {
    if (cancelled || !isAlive(map)) return;
    try {
      map.invalidateSize({ animate: false });
      const size = map.getSize();
      if (size.x === 0 || size.y === 0) {
        // Hidden or not laid out yet: try again on the next frame, a few times.
        if (++tries < 20) raf = requestAnimationFrame(step);
        return;
      }
      fn(map);
    } catch {
      // A map error must never crash the page.
    }
  };

  try {
    map.whenReady(() => {
      if (cancelled) return;
      raf = requestAnimationFrame(step);
    });
  } catch {
    // map was already removed
  }

  return () => {
    cancelled = true;
    cancelAnimationFrame(raf);
  };
}
