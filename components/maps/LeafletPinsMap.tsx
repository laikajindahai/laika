"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap } from "react-leaflet";
import { URGENCY_COLOR } from "@/lib/maps";
import type { Case } from "@/lib/types";

function FitAll({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join(";");
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0], 15);
    else map.fitBounds(L.latLngBounds(points), { padding: [30, 30] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

// Fallback overview map (OpenStreetMap): every open case, coloured by urgency.
export default function LeafletPinsMap({ cases }: { cases: Case[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />;

  const points = cases.map((c) => [c.lat!, c.lng!] as [number, number]);
  return (
    <MapContainer
      key="overview"
      center={points[0]}
      zoom={12}
      scrollWheelZoom={false}
      className="z-0 h-56 w-full rounded-xl border border-stone-200"
    >
      <FitAll points={points} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {cases.map((c) => (
        <CircleMarker
          key={c.id}
          center={[c.lat!, c.lng!]}
          radius={9}
          pathOptions={{ color: "#ffffff", weight: 2, fillColor: URGENCY_COLOR[c.urgency], fillOpacity: 1 }}
        />
      ))}
    </MapContainer>
  );
}
