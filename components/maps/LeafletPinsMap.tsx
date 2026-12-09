"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { BENGALURU, finitePoints, whenMapSafe, type LatLng } from "@/lib/leafletSafe";
import { URGENCY_COLOR } from "@/lib/maps";
import type { Case } from "@/lib/types";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Fallback overview map (OpenStreetMap): every open case, coloured by urgency.
//
// The Leaflet map is created in an effect and removed in that effect's cleanup. Next.js keeps a page
// you navigated away from alive but hidden and re-runs its effects when you come back, so a map that
// is created any other way ends up being used after it was removed (the "_leaflet_pos" crash).
export default function LeafletPinsMap({ cases }: { cases: Case[] }) {
  const mounted = useIsClient();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  const valid = finitePoints(cases);
  const key = valid.map((c) => `${c.id}:${c.lat},${c.lng}:${c.urgency}`).join(";");

  // Create and destroy the map.
  useEffect(() => {
    const el = box.current;
    if (!mounted || !el) return;
    const map = L.map(el, { center: BENGALURU, zoom: 12, scrollWheelZoom: false });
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
  }, [mounted]);

  // Draw the pins and frame them.
  useEffect(() => {
    const map = mapRef.current;
    if (!mounted || !map) return;
    const group = L.layerGroup().addTo(map);
    const points: LatLng[] = [];
    for (const c of valid) {
      points.push([c.lat!, c.lng!]);
      L.circleMarker([c.lat!, c.lng!], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: URGENCY_COLOR[c.urgency],
        fillOpacity: 1,
      }).addTo(group);
    }
    const cancel =
      points.length === 0
        ? () => {}
        : whenMapSafe(map, (m) => {
            if (points.length === 1) m.setView(points[0], 15, { animate: false });
            else m.fitBounds(L.latLngBounds(points), { padding: [30, 30], animate: false });
          });
    return () => {
      cancel();
      try {
        group.remove();
      } catch {
        // the map is already gone
      }
    };
    // `key` stands in for `valid`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, key]);

  if (!mounted) return <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />;
  return <div ref={box} className="z-0 h-56 w-full rounded-xl border border-stone-200" />;
}
