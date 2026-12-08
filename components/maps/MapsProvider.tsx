"use client";

import { useEffect, useState } from "react";
import { APIProvider, useApiLoadingStatus } from "@vis.gl/react-google-maps";
import { HAS_MAPS_KEY, MAPS_KEY, MAP_LIBRARIES } from "@/lib/maps";
import { useMapFailure } from "./useMapFailure";

const LOAD_TIMEOUT_MS = 10_000;

function Skeleton() {
  return <div className="h-full min-h-40 w-full animate-pulse rounded-xl bg-stone-200" />;
}

// Shows the Google content once the script has loaded. If it fails, is refused (bad key), draws
// its own error panel or takes too long, it quietly shows the fallback instead.
function Gate({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const status = useApiLoadingStatus();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const refused = useMapFailure(box);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (status === "LOADED") return;
    const t = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [status]);

  if (status === "FAILED" || status === "AUTH_FAILURE" || timedOut || refused) return <>{fallback}</>;
  if (status !== "LOADED") return <Skeleton />;
  return (
    <div ref={setBox} className="h-full w-full">
      {children}
    </div>
  );
}

export default function MapsProvider({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  if (!HAS_MAPS_KEY) return <>{fallback}</>;
  return (
    <APIProvider apiKey={MAPS_KEY} libraries={MAP_LIBRARIES}>
      <Gate fallback={fallback}>{children}</Gate>
    </APIProvider>
  );
}
