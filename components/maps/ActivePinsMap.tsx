"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { Map, Marker, useMap } from "@vis.gl/react-google-maps";
import { HAS_MAPS_KEY, URGENCY_COLOR } from "@/lib/maps";
import type { Case, Urgency } from "@/lib/types";
import MapsProvider from "./MapsProvider";

const LeafletPinsMap = dynamic(() => import("./LeafletPinsMap"), {
  ssr: false,
  loading: () => <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />,
});

function FitAll({ cases }: { cases: Case[] }) {
  const map = useMap();
  const key = cases.map((c) => `${c.lat},${c.lng}`).join(";");
  useEffect(() => {
    if (!map || cases.length === 0) return;
    if (cases.length === 1) {
      map.setCenter({ lat: cases[0].lat!, lng: cases[0].lng! });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const c of cases) bounds.extend({ lat: c.lat!, lng: c.lng! });
    map.fitBounds(bounds, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

// Rendered only after the Google script has loaded (MapsProvider guarantees it), because the
// marker icons use the `google` global.
function GoogleOverview({ cases }: { cases: Case[] }) {
  return (
    <Map
      key="overview"
      defaultCenter={{ lat: cases[0].lat!, lng: cases[0].lng! }}
      defaultZoom={11}
      gestureHandling="cooperative"
      disableDefaultUI
      className="h-56 w-full"
    >
      <FitAll cases={cases} />
      {cases.map((c) => (
        <Marker
          key={c.id}
          position={{ lat: c.lat!, lng: c.lng! }}
          title={`${c.urgency}: ${c.label}`}
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: URGENCY_COLOR[c.urgency],
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2,
          }}
        />
      ))}
    </Map>
  );
}

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];

// Overview of open cases, pins coloured by urgency. Cases need coordinates.
export default function ActivePinsMap({ cases }: { cases: Case[] }) {
  const leaflet = <LeafletPinsMap cases={cases} />;
  return (
    <div>
      <div className="h-56 w-full overflow-hidden rounded-xl border border-stone-200">
        {HAS_MAPS_KEY ? (
          <MapsProvider fallback={leaflet}>
            <GoogleOverview cases={cases} />
          </MapsProvider>
        ) : (
          leaflet
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-stone-600">
        {URGENCIES.map((u) => (
          <span key={u} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: URGENCY_COLOR[u] }} />
            {u}
          </span>
        ))}
      </div>
    </div>
  );
}
