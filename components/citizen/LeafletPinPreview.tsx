"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { BENGALURU, whenMapSafe } from "@/lib/leafletSafe";

export interface Point {
  lat: number;
  lng: number;
}

const pin = L.divIcon({
  className: "",
  html: '<div style="width:20px;height:20px;border-radius:9999px;background:#c2514e;border:3px solid #ededed;transform:translate(-50%,-50%)"></div>',
  iconSize: [0, 0],
});

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Fallback preview (OpenStreetMap) with a draggable pin.
//
// The Leaflet map is created in an effect and removed in that effect's cleanup, so it survives
// Next.js hiding and re-showing the page (see TrackMapInner).
export default function LeafletPinPreview({ point, onMove }: { point: Point; onMove: (p: Point) => void }) {
  const mounted = useIsClient();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const moveRef = useRef(onMove);
  useEffect(() => {
    moveRef.current = onMove;
  });

  const valid = Number.isFinite(point.lat) && Number.isFinite(point.lng);
  const lat = valid ? point.lat : BENGALURU[0];
  const lng = valid ? point.lng : BENGALURU[1];

  // Create and destroy the map.
  useEffect(() => {
    const el = box.current;
    if (!mounted || !el) return;
    const map = L.map(el, { center: [lat, lng], zoom: 17, scrollWheelZoom: false });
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
    // Built once per mount. The pin and framing follow `point` in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // The draggable pin, and keeping the map centred on it.
  useEffect(() => {
    const map = mapRef.current;
    if (!mounted || !map) return;
    const marker = L.marker([lat, lng], { icon: pin, draggable: true }).addTo(map);
    marker.on("dragend", () => {
      const ll = marker.getLatLng();
      moveRef.current({ lat: ll.lat, lng: ll.lng });
    });
    const cancel = whenMapSafe(map, (m) => m.setView([lat, lng], m.getZoom(), { animate: false }));
    return () => {
      cancel();
      try {
        marker.off();
        marker.remove();
      } catch {
        // the map is already gone
      }
    };
  }, [mounted, lat, lng]);

  if (!mounted) return <div className="h-44 w-full rounded-md bg-raised" />;
  return <div ref={box} className="z-0 h-44 w-full rounded-md border border-line-strong" />;
}
