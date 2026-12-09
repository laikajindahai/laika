"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import MapBoundary from "@/components/maps/MapBoundary";
import { URGENCY_COLOR } from "@/lib/maps";
import { rescuerPosition } from "@/lib/tracking";
import { SPECIES_LABEL } from "@/lib/triage";
import { isActiveRescue, isOpen, STATUS_LABEL, type Case, type Urgency } from "@/lib/types";

// Leaflet and OpenStreetMap, loaded on the client only.
const LeafletPinsMap = dynamic(() => import("@/components/maps/LeafletPinsMap"), {
  ssr: false,
  loading: () => <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />,
});

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];

// A map of every open case across all NGOs (pins coloured by urgency), and the rescues in progress.
export default function ActiveRescues({ cases, now }: { cases: Case[]; now: number | null }) {
  const active = cases.filter((c) => c.rescuer && isActiveRescue(c.status));
  const pins = cases.filter((c) => isOpen(c.status) && c.lat !== undefined && c.lng !== undefined);
  if (pins.length === 0 && active.length === 0) return null;

  return (
    <section>
      <h2 className="mb-3 text-lg font-extrabold">Rescues in progress</h2>
      {pins.length > 0 && (
        <div className="mb-4">
          <MapBoundary>
            <LeafletPinsMap cases={pins} />
          </MapBoundary>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-stone-600">
            {URGENCIES.map((u) => (
              <span key={u} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: URGENCY_COLOR[u] }} />
                {u}
              </span>
            ))}
          </div>
        </div>
      )}
      {active.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {active.map((c) => {
            const pos = now === null ? null : rescuerPosition(c, now);
            const eta =
              c.status === "arrived" || pos?.progress === 1
                ? "On site"
                : pos
                  ? `ETA ${pos.etaMinutes} min`
                  : `ETA ${c.etaMinutes ?? "?"} min`;
            return (
              <Link
                key={c.id}
                href={`/admin/case/${c.id}`}
                className="min-w-52 rounded-xl border border-stone-200 bg-white px-4 py-3 hover:bg-stone-50"
              >
                <p className="font-semibold">
                  {SPECIES_LABEL[c.species]} · {c.rescuer!.name}
                </p>
                <p className="text-sm text-stone-600">
                  {eta} · {STATUS_LABEL[c.status]}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
