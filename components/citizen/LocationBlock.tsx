"use client";

import { useEffect, useRef, useState } from "react";
import { useMapFailure } from "@/components/maps/useMapFailure";
import dynamic from "next/dynamic";
import {
  APIProvider,
  Map,
  Marker,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { emojiIcon, HAS_MAPS_KEY, MAPS_KEY, MAP_LIBRARIES } from "@/lib/maps";
import type { Point } from "./LeafletPinPreview";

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

interface Suggestion {
  text: string;
  pick: () => Promise<Point | null>;
}

function PanTo({ point }: { point: Point }) {
  const map = useMap();
  useEffect(() => {
    map?.panTo(point);
  }, [map, point]);
  return null;
}

function GooglePinPreview({ point, onMove }: { point: Point; onMove: (p: Point) => void }) {
  return (
    <Map
      key="pin-preview"
      defaultCenter={point}
      defaultZoom={17}
      gestureHandling="cooperative"
      disableDefaultUI
      className="h-44 w-full overflow-hidden rounded-2xl border-2 border-stone-400"
    >
      <PanTo point={point} />
      <Marker
        position={point}
        draggable
        icon={emojiIcon("📍", "bottom", 40)}
        onDragEnd={(e) => {
          const ll = e.latLng;
          if (ll) onMove({ lat: ll.lat(), lng: ll.lng() });
        }}
      />
    </Map>
  );
}

// Google preview, or OpenStreetMap when Google is off, failed, or refused the key.
function PinPreview({ google, point, onMove }: { google: boolean; point: Point; onMove: (p: Point) => void }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const refused = useMapFailure(box);
  if (!google || refused) return <LeafletPinPreview point={point} onMove={onMove} />;
  return (
    <div ref={setBox}>
      <GooglePinPreview point={point} onMove={onMove} />
    </div>
  );
}

function LocationUI({
  geo,
  setGeo,
  landmark,
  setLandmark,
  demoLoc,
  setDemoLoc,
  demoPoint,
  google,
  places,
  geocoding,
}: LocationProps & {
  google: boolean; // Google Maps is loaded and usable
  places: google.maps.PlacesLibrary | null;
  geocoding: google.maps.GeocodingLibrary | null;
}) {
  const [geoMsg, setGeoMsg] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const token = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const landmarkRef = useRef(landmark);
  const autoAddress = useRef(""); // the last address we filled in ourselves
  const point = demoPoint ?? geo; // the demo location wins, as before

  useEffect(() => {
    landmarkRef.current = landmark;
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  // Turns a position into a readable address. Never overwrites something the citizen typed.
  async function reverse(p: Point) {
    if (!geocoding) return;
    try {
      const res = await new geocoding.Geocoder().geocode({ location: p });
      const addr = res.results[0]?.formatted_address;
      const current = landmarkRef.current.trim();
      if (addr && (!current || current === autoAddress.current)) {
        autoAddress.current = addr;
        setLandmark(addr);
      }
    } catch {
      // no address: the pin still works
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoMsg("Location not available. Type a landmark instead.");
      return;
    }
    setGeoMsg("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setGeo(p);
        setGeoMsg("");
        void reverse(p);
      },
      () => setGeoMsg("Could not get location. Type a landmark instead."),
      { timeout: 8000, enableHighAccuracy: true },
    );
  }

  function onLandmark(v: string) {
    setLandmark(v);
    clearTimeout(timer.current);
    if (!places || v.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions: found } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: v,
          includedRegionCodes: ["in"], // India only
          sessionToken: token.current,
        });
        setSuggestions(
          found
            .filter((s) => s.placePrediction)
            .slice(0, 5)
            .map((s) => ({
              text: s.placePrediction!.text.toString(),
              pick: async () => {
                const place = s.placePrediction!.toPlace();
                await place.fetchFields({ fields: ["location"] });
                return place.location ? { lat: place.location.lat(), lng: place.location.lng() } : null;
              },
            })),
        );
      } catch {
        setSuggestions([]); // autocomplete is a bonus: typing still works
      }
    }, 250);
  }

  async function choose(s: Suggestion) {
    setLandmark(s.text);
    autoAddress.current = s.text;
    setSuggestions([]);
    token.current = null;
    try {
      const p = await s.pick();
      if (p) {
        setGeo(p);
        setDemoLoc("");
      }
    } catch {
      // keep the typed text
    }
  }

  function movePin(p: Point) {
    setGeo(p);
    setDemoLoc(""); // a dragged pin replaces the demo override
    void reverse(p);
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

      <div className="relative">
        <input
          value={landmark}
          onChange={(e) => onLandmark(e.target.value)}
          placeholder="Landmark (for example: next to the bus stop)"
          autoComplete="off"
          className={FIELD}
        />
        {suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border-2 border-stone-950 bg-white shadow-lg">
            {suggestions.map((s) => (
              <li key={s.text}>
                <button
                  type="button"
                  onClick={() => choose(s)}
                  className="block w-full border-b border-stone-200 px-4 py-3 text-left text-base font-semibold last:border-b-0 active:bg-stone-100"
                >
                  📍 {s.text}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {point && (
        <div>
          <PinPreview google={google} point={point} onMove={movePin} />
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

// Reads the Maps libraries. If Google fails or is refused, `google` stays false and the
// OpenStreetMap preview is used with no message.
function GoogleLocation(props: LocationProps) {
  const status = useApiLoadingStatus();
  const places = useMapsLibrary("places");
  const geocoding = useMapsLibrary("geocoding");
  return <LocationUI {...props} google={status === "LOADED"} places={places} geocoding={geocoding} />;
}

export default function LocationBlock(props: LocationProps) {
  if (!HAS_MAPS_KEY) return <LocationUI {...props} google={false} places={null} geocoding={null} />;
  return (
    <APIProvider apiKey={MAPS_KEY} libraries={MAP_LIBRARIES}>
      <GoogleLocation {...props} />
    </APIProvider>
  );
}
