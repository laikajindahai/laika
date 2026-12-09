"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { BENGALURU, whenMapSafe, type LatLng } from "@/lib/leafletSafe";
import { hasPin, type Listing } from "@/lib/hospitals";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Small grey pins for directory listings (admin contacts page). Citywide listings have no pin.
// Same lifecycle as LeafletPinsMap: the map is made and removed in effects.
export default function ListingsMap({ listings }: { listings: Listing[] }) {
  const mounted = useIsClient();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  const pins = listings.filter(hasPin);
  const key = pins.map((l) => `${l.id}:${l.lat},${l.lng}`).join(";");

  useEffect(() => {
    const el = box.current;
    if (!mounted || !el) return;
    const map = L.map(el, { center: BENGALURU, zoom: 11, scrollWheelZoom: false });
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

  useEffect(() => {
    const map = mapRef.current;
    if (!mounted || !map) return;
    const group = L.layerGroup().addTo(map);
    const points: LatLng[] = [];
    for (const l of pins) {
      points.push([l.lat as number, l.lng as number]);
      L.circleMarker([l.lat as number, l.lng as number], {
        radius: 5,
        color: "#ffffff",
        weight: 1,
        fillColor: "#78716c",
        fillOpacity: 0.9,
      })
        .bindTooltip(l.name)
        .addTo(group);
    }
    const cancel =
      points.length === 0
        ? () => {}
        : whenMapSafe(map, (m) => {
            if (points.length === 1) m.setView(points[0], 14, { animate: false });
            else m.fitBounds(L.latLngBounds(points), { padding: [20, 20], animate: false });
          });
    return () => {
      cancel();
      try {
        group.remove();
      } catch {
        // the map is already gone
      }
    };
    // `key` stands in for `pins`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, key]);

  if (!mounted) return <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />;
  return <div ref={box} className="z-0 h-56 w-full rounded-xl border border-stone-200" />;
}
