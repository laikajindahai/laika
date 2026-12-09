"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { isFinitePoint, whenMapSafe } from "@/lib/leafletSafe";
import { useRescuerPosition } from "@/lib/tracking";
import type { Case } from "@/lib/types";

// divIcons avoid Leaflet's default marker images, which do not resolve under bundlers.
const pinIcon = L.divIcon({
  className: "",
  html: '<div style="width:16px;height:16px;border-radius:9999px;background:#c2514e;border:2px solid #ededed;transform:translate(-50%,-50%)"></div>',
  iconSize: [0, 0],
});
const rescuerIcon = L.divIcon({
  className: "",
  html: '<div style="width:14px;height:14px;border-radius:9999px;background:#5e9c76;border:2px solid #ededed;transform:translate(-50%,-50%)"></div>',
  iconSize: [0, 0],
});

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const PLACEHOLDER = <div className="h-72 w-full rounded-md bg-raised" />;

// The Leaflet map is created in an effect and removed in that effect's cleanup. Next.js keeps a page
// you navigated away from alive but hidden and re-runs its effects when you come back, so a map that
// is created any other way ends up being used after it was removed (the "_leaflet_pos" crash).
export default function TrackMapInner({ c }: { c: Case }) {
  const mounted = useIsClient();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  // Position is derived from elapsed time on every tick. It is not stored in map or app state.
  const pos = useRescuerPosition(c, 500);

  const ok = isFinitePoint([c.lat, c.lng]);
  const caseLat = c.lat as number;
  const caseLng = c.lng as number;
  const hasStart = Boolean(c.rescuer) && isFinitePoint([c.startLat, c.startLng]);
  const startLat = hasStart ? (c.startLat as number) : null;
  const startLng = hasStart ? (c.startLng as number) : null;
  const nowLat = pos ? pos.lat : startLat;
  const nowLng = pos ? pos.lng : startLng;

  // Create and destroy the map.
  useEffect(() => {
    const el = box.current;
    if (!mounted || !ok || !el) return;
    const map = L.map(el, { center: [caseLat, caseLng], zoom: 16, scrollWheelZoom: false });
    L.tileLayer(TILES, { attribution: ATTRIBUTION }).addTo(map);
    mapRef.current = map;
    return () => {
      mapRef.current = null;
      try {
        map.remove();
      } catch {
        // already removed
      }
    };
    // The map is built once per mount. Moving things is done by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, ok]);

  // The case pin, the rescuer's start line, and framing the route.
  useEffect(() => {
    const map = mapRef.current;
    if (!mounted || !ok || !map) return;
    const group = L.layerGroup().addTo(map);
    L.marker([caseLat, caseLng], { icon: pinIcon }).addTo(group);
    if (startLat !== null && startLng !== null) {
      L.polyline(
        [
          [startLat, startLng],
          [caseLat, caseLng],
        ],
        { color: "#8c8c8c", weight: 3, dashArray: "6 8" },
      ).addTo(group);
    }
    const cancel = whenMapSafe(map, (m) => {
      if (startLat === null || startLng === null) {
        m.setView([caseLat, caseLng], 16, { animate: false });
      } else {
        m.fitBounds(
          [
            [startLat, startLng],
            [caseLat, caseLng],
          ],
          { padding: [40, 40], animate: false },
        );
      }
    });
    return () => {
      cancel();
      try {
        group.remove();
      } catch {
        // the map is already gone
      }
    };
  }, [mounted, ok, caseLat, caseLng, startLat, startLng]);

  // The rescuer's current position and the green line to the case.
  useEffect(() => {
    const map = mapRef.current;
    if (!mounted || !ok || !map || nowLat === null || nowLng === null) return;
    const group = L.layerGroup().addTo(map);
    L.polyline(
      [
        [nowLat, nowLng],
        [caseLat, caseLng],
      ],
      { color: "#5e9c76", weight: 4 },
    ).addTo(group);
    L.marker([nowLat, nowLng], { icon: rescuerIcon }).addTo(group);
    return () => {
      try {
        group.remove();
      } catch {
        // the map is already gone
      }
    };
  }, [mounted, ok, caseLat, caseLng, nowLat, nowLng]);

  if (!mounted) return PLACEHOLDER;
  if (!ok) return null;

  return (
    <div>
      {pos && c.rescuer && (
        <p className="mb-2 text-sm tnum">
          {pos.progress >= 1
            ? `${c.rescuer.name} has reached the spot`
            : `${c.rescuer.name} is on the way · ETA ${pos.etaMinutes} min`}
        </p>
      )}
      <div ref={box} className="z-0 h-72 w-full rounded-md border border-line" />
    </div>
  );
}
