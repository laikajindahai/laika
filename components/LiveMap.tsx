"use client";

import dynamic from "next/dynamic";
import type { Case } from "@/lib/types";
import MapBoundary from "@/components/maps/MapBoundary";

// Leaflet and OpenStreetMap. Leaflet touches `window`, so it is loaded on the client only.
const TrackMapInner = dynamic(() => import("./TrackMapInner"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-xl bg-stone-200" />,
});

export default function LiveMap({ c }: { c: Case }) {
  if (c.lat === undefined || c.lng === undefined) {
    return <p className="text-sm text-stone-600">No GPS location was shared, so there is no map.</p>;
  }
  return (
    <MapBoundary className="h-72 w-full">
      <TrackMapInner c={c} />
    </MapBoundary>
  );
}
