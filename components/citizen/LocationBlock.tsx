"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";
import MapBoundary from "@/components/maps/MapBoundary";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Field, Input } from "@/components/ui/Field";
import type { Point } from "./LeafletPinPreview";

// Leaflet and OpenStreetMap, loaded on the client only.
const LeafletPinPreview = dynamic(() => import("./LeafletPinPreview"), {
  ssr: false,
  loading: () => <div className="h-44 w-full rounded-md bg-raised" />,
});

export interface LocationProps {
  geo: Point | null;
  setGeo: (p: Point | null) => void;
  landmark: string;
  setLandmark: (v: string) => void;
  demoLoc: string;
  setDemoLoc: (v: string) => void;
  demoPoint: Point | null;
}

// Browser location with a "Change" link, a landmark box, a draggable-pin preview, and the demo lat,lng override.
export default function LocationBlock({ geo, setGeo, landmark, setLandmark, demoLoc, setDemoLoc, demoPoint }: LocationProps) {
  const [geoMsg, setGeoMsg] = useState("");
  const [finding, setFinding] = useState(false);
  const point = demoPoint ?? geo; // the demo location wins over GPS

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoMsg("Location is not available. Type a landmark instead.");
      return;
    }
    setGeoMsg("");
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setFinding(false);
      },
      () => {
        setFinding(false);
        setGeoMsg("Could not get your location. Type a landmark instead.");
      },
      { timeout: 8000, enableHighAccuracy: true },
    );
  }

  function movePin(p: Point) {
    setGeo(p);
    setDemoLoc(""); // a dragged pin replaces the demo override
  }

  return (
    <div className="flex flex-col gap-4">
      {point ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface px-3 py-2">
          <p className="flex items-center gap-2 text-sm">
            <Icon as={MapPin} />
            <span>
              Location shared <span className="tnum text-muted">({point.lat.toFixed(3)}, {point.lng.toFixed(3)})</span>
            </span>
          </p>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={finding}
            className="inline-flex min-h-12 items-center px-1 text-sm text-orange underline transition-colors duration-150 hover:text-orange-hover disabled:opacity-40"
          >
            {finding ? "Finding you" : "Change"}
          </button>
        </div>
      ) : (
        <Button variant="secondary" onClick={useMyLocation} loading={finding} block icon={finding ? undefined : <Icon as={MapPin} />}>
          {finding ? "Finding you" : "Use my location"}
        </Button>
      )}
      {geoMsg && (
        <p role="alert" className="text-sm text-fg">
          {geoMsg}
        </p>
      )}

      <Field label="Landmark" hint="For example: next to the bus stop">
        {(id, d) => <Input id={id} aria-describedby={d} value={landmark} onChange={(e) => setLandmark(e.target.value)} />}
      </Field>

      {point && (
        <div>
          <MapBoundary className="h-44 w-full">
            <LeafletPinPreview point={point} onMove={movePin} />
          </MapBoundary>
          <p className="mt-1 text-xs text-muted">Drag the pin to correct the position.</p>
        </div>
      )}

      <details className="text-sm text-muted">
        <summary className="inline-flex min-h-12 cursor-pointer items-center">Demo location for testing</summary>
        <div className="mt-1">
          <Input value={demoLoc} onChange={(e) => setDemoLoc(e.target.value)} placeholder="12.9177, 77.6233" aria-label="Demo location, latitude and longitude" />
          {demoLoc && (
            <p className="mt-1 text-xs text-fg">{demoPoint ? "Using the demo location instead of GPS." : "Use the form 12.9177, 77.6233"}</p>
          )}
        </div>
      </details>
    </div>
  );
}
