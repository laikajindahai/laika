"use client";

import dynamic from "next/dynamic";
import { HAS_MAPS_KEY } from "@/lib/maps";
import type { Case } from "@/lib/types";
import MapsProvider from "@/components/maps/MapsProvider";
import GoogleTrackMap from "@/components/maps/GoogleTrackMap";

// Leaflet and OpenStreetMap are the fallback when there is no Google Maps key or it fails to load.
// Leaflet touches `window`, so it is loaded on the client only.
const LeafletTrackMap = dynamic(() => import("./TrackMapInner"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-xl bg-stone-200" />,
});

export default function LiveMap({ c }: { c: Case }) {
  if (c.lat === undefined || c.lng === undefined) {
    return <p className="text-sm text-stone-600">No GPS location was shared, so there is no map.</p>;
  }
  const leaflet = <LeafletTrackMap c={c} />;
  if (!HAS_MAPS_KEY) return leaflet;
  return (
    <MapsProvider fallback={leaflet}>
      <GoogleTrackMap key={c.id} c={c} />
    </MapsProvider>
  );
}
