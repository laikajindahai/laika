"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import MapBoundary from "@/components/maps/MapBoundary";
import type { Point } from "./LeafletPinPreview";

// Leaflet and OpenStreetMap, loaded on the client only.
const LeafletPinPreview = dynamic(() => import("./LeafletPinPreview"), {
  ssr: false,
  loading: () => <div className="h-44 w-full animate-pulse rounded-2xl bg-stone-200" />,
});

const BTN = "w-full rounded-2xl p-5 text-xl font-extrabold";
const FIELD = "w-full rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg";

export interface LocationProps {
  geo: Point | null;
  setGeo: (p: Point | null) => void;
  landmark: string;
  setLandmark: (v: string) => void;
  demoLoc: string;
  setDemoLoc: (v: string) => void;
  demoPoint: Point | null;
}

// "Use my location" (browser GPS), a landmark box, a draggable-pin preview, and the demo lat,lng override.
export default function LocationBlock({
  geo,
  setGeo,
  landmark,
  setLandmark,
  demoLoc,
  setDemoLoc,
  demoPoint,
}: LocationProps) {
  const [geoMsg, setGeoMsg] = useState("");
  const point = demoPoint ?? geo; // the demo location wins over GPS

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoMsg("Location not available. Type a landmark instead.");
      return;
    }
    setGeoMsg("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoMsg("");
      },
      () => setGeoMsg("Could not get location. Type a landmark instead."),
      { timeout: 8000, enableHighAccuracy: true },
    );
  }

  function movePin(p: Point) {
    setGeo(p);
    setDemoLoc(""); // a dragged pin replaces the demo override
  }

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={useMyLocation}
        className={`${BTN} ${geo ? "bg-emerald-700 text-white" : "border-2 border-stone-950 bg-white"}`}
      >
        {geo ? `📍 Location shared (${geo.lat.toFixed(3)}, ${geo.lng.toFixed(3)})` : "📍 Use my location"}
      </button>
      {geoMsg && <p className="text-sm font-bold text-red-800">{geoMsg}</p>}

      <input
        value={landmark}
        onChange={(e) => setLandmark(e.target.value)}
        placeholder="Landmark (for example: next to the bus stop)"
        className={FIELD}
      />

      {point && (
        <div>
          <MapBoundary className="h-44 w-full">
            <LeafletPinPreview point={point} onMove={movePin} />
          </MapBoundary>
          <p className="mt-1 text-xs font-bold text-stone-600">Drag the pin to correct the position.</p>
        </div>
      )}

      <div>
        <input
          value={demoLoc}
          onChange={(e) => setDemoLoc(e.target.value)}
          placeholder="Demo location: lat,lng (for testing)"
          className="w-full rounded-xl border border-dashed border-stone-400 bg-stone-50 p-3 text-sm"
        />
        {demoLoc && (
          <p className={`mt-1 text-xs font-semibold ${demoPoint ? "text-emerald-800" : "text-red-800"}`}>
            {demoPoint ? "Using the demo location instead of GPS." : "Use the form 12.9177, 77.6233"}
          </p>
        )}
      </div>
    </div>
  );
}
