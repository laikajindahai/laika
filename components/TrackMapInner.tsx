"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import { useRescuerPosition } from "@/lib/tracking";
import type { Case } from "@/lib/types";

// divIcons avoid Leaflet's default marker images, which do not resolve under bundlers.
const pinIcon = L.divIcon({
  className: "",
  html: '<div style="font-size:30px;line-height:1;transform:translate(-50%,-100%)">📍</div>',
  iconSize: [0, 0],
});
const rescuerIcon = L.divIcon({
  className: "",
  html: '<div style="font-size:28px;line-height:1;transform:translate(-50%,-50%);filter:drop-shadow(0 1px 2px #0006)">🛵</div>',
  iconSize: [0, 0],
});

// Re-frames the existing map when the route changes. The MapContainer itself is never remounted.
function FitRoute({ start, end }: { start: [number, number] | null; end: [number, number] }) {
  const map = useMap();
  const sLat = start?.[0];
  const sLng = start?.[1];
  const [eLat, eLng] = end;
  useEffect(() => {
    if (sLat === undefined || sLng === undefined) {
      map.setView([eLat, eLng], 16);
    } else {
      map.fitBounds(
        [
          [sLat, sLng],
          [eLat, eLng],
        ],
        { padding: [40, 40] },
      );
    }
  }, [map, sLat, sLng, eLat, eLng]);
  return null;
}

const PLACEHOLDER = <div className="h-72 w-full animate-pulse rounded-xl bg-stone-200" />;

export default function TrackMapInner({ c }: { c: Case }) {
  // Render the map only after mount, so Leaflet never sees a half-initialised or reused container.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  // Position is derived from elapsed time on every tick. It is not stored in map or app state.
  const pos = useRescuerPosition(c, 500);

  if (!mounted) return PLACEHOLDER;

  const caseAt: [number, number] = [c.lat!, c.lng!];
  const startAt: [number, number] | null =
    c.rescuer && c.startLat !== undefined && c.startLng !== undefined ? [c.startLat, c.startLng] : null;
  const now: [number, number] | null = pos ? [pos.lat, pos.lng] : startAt;

  return (
    <div>
      {pos && c.rescuer && (
        <p className="mb-2 text-sm font-bold">
          {pos.progress >= 1
            ? `${c.rescuer.name} has reached the spot`
            : `${c.rescuer.name} is on the way · ETA ${pos.etaMinutes} min`}
        </p>
      )}
      <MapContainer
        key={c.id}
        center={caseAt}
        zoom={16}
        scrollWheelZoom={false}
        className="z-0 h-72 w-full rounded-xl border border-stone-300"
      >
        <FitRoute start={startAt} end={caseAt} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={caseAt} icon={pinIcon} />
        {startAt && (
          <Polyline positions={[startAt, caseAt]} pathOptions={{ color: "#78716c", weight: 3, dashArray: "6 8" }} />
        )}
        {now && <Polyline positions={[now, caseAt]} pathOptions={{ color: "#047857", weight: 4 }} />}
        {now && <Marker position={now} icon={rescuerIcon} />}
      </MapContainer>
    </div>
  );
}
