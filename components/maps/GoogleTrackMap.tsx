"use client";

import { useEffect } from "react";
import { Map, Marker, Polyline, useMap } from "@vis.gl/react-google-maps";
import { emojiIcon } from "@/lib/maps";
import { useRescuerPosition } from "@/lib/tracking";
import type { Case } from "@/lib/types";

type LatLng = { lat: number; lng: number };

// Frames the route once, when it changes. The map itself is never remounted.
function FitRoute({ start, end }: { start: LatLng | null; end: LatLng }) {
  const map = useMap();
  const sLat = start?.lat;
  const sLng = start?.lng;
  const eLat = end.lat;
  const eLng = end.lng;
  // Primitive dependencies, so this runs when the route changes and not on every position tick.
  useEffect(() => {
    if (!map) return;
    if (sLat === undefined || sLng === undefined) {
      map.setCenter({ lat: eLat, lng: eLng });
      map.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: sLat, lng: sLng });
    bounds.extend({ lat: eLat, lng: eLng });
    map.fitBounds(bounds, 48);
  }, [map, sLat, sLng, eLat, eLng]);
  return null;
}

// Case pin, rescuer marker, straight route line and live ETA. The rescuer position is worked out
// from elapsed time on every tick (60 seconds for the whole trip), and is not stored anywhere.
export default function GoogleTrackMap({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 500);
  const caseAt: LatLng = { lat: c.lat!, lng: c.lng! };
  const startAt: LatLng | null =
    c.rescuer && c.startLat !== undefined && c.startLng !== undefined ? { lat: c.startLat, lng: c.startLng } : null;
  const now: LatLng | null = pos ? { lat: pos.lat, lng: pos.lng } : startAt;

  return (
    <div>
      {pos && c.rescuer && (
        <p className="mb-2 text-sm font-bold">
          {pos.progress >= 1
            ? `${c.rescuer.name} has reached the spot`
            : `${c.rescuer.name} is on the way · ETA ${pos.etaMinutes} min`}
        </p>
      )}
      <Map
        key={c.id}
        defaultCenter={caseAt}
        defaultZoom={16}
        gestureHandling="cooperative"
        className="h-72 w-full overflow-hidden rounded-xl border border-stone-300"
      >
        <FitRoute start={startAt} end={caseAt} />
        {startAt && <Polyline path={[startAt, caseAt]} strokeColor="#78716c" strokeOpacity={0.5} strokeWeight={3} />}
        {now && <Polyline path={[now, caseAt]} strokeColor="#047857" strokeOpacity={1} strokeWeight={5} />}
        <Marker position={caseAt} icon={emojiIcon("📍", "bottom", 36)} />
        {now && <Marker position={now} icon={emojiIcon("🛵", "center", 34)} />}
      </Map>
    </div>
  );
}
