"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import MapBoundary from "@/components/maps/MapBoundary";
import { URGENCY_COLOR } from "@/lib/maps";
import { rescuerPosition } from "@/lib/tracking";
import { SPECIES_LABEL } from "@/lib/triage";
import { isActiveRescue, isOpen, STATUS_LABEL, type Case, type Urgency } from "@/lib/types";
import EmptyState from "@/components/ui/EmptyState";

// Leaflet and OpenStreetMap, loaded on the client only, with a placeholder of the same height.
const LeafletPinsMap = dynamic(() => import("@/components/maps/LeafletPinsMap"), {
  ssr: false,
  loading: () => <div className="h-56 w-full rounded-md bg-raised" />,
});

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];

// A map of every open case across all NGOs (pins coloured by urgency), and the rescues in progress.
export default function ActiveRescues({ cases, now }: { cases: Case[]; now: number | null }) {
  const active = cases.filter((c) => c.rescuer && isActiveRescue(c.status));
  const pins = cases.filter((c) => isOpen(c.status) && c.lat !== undefined && c.lng !== undefined);
  if (pins.length === 0 && active.length === 0) return <EmptyState title="No open cases to show." />;

  return (
    <div className="flex flex-col gap-4">
      {pins.length > 0 && (
        <div>
          <MapBoundary className="h-56 w-full">
            <LeafletPinsMap cases={pins} />
          </MapBoundary>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
            {URGENCIES.map((u) => (
              <span key={u} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: URGENCY_COLOR[u] }} />
                {u}
              </span>
            ))}
          </div>
        </div>
      )}
      {active.length > 0 && (
        <ul className="flex gap-3 overflow-x-auto pb-1">
          {active.map((c) => {
            const pos = now === null ? null : rescuerPosition(c, now);
            const eta =
              c.status === "arrived" || pos?.progress === 1
                ? "On site"
                : pos
                  ? `ETA ${pos.etaMinutes} min`
                  : `ETA ${c.etaMinutes ?? "?"} min`;
            return (
              <li key={c.id} className="shrink-0">
                <Link
                  href={`/admin/case/${c.id}`}
                  className="block min-h-11 min-w-52 rounded-md border border-line bg-surface px-4 py-2.5 transition-colors duration-150 hover:bg-raised"
                >
                  <p className="text-sm">
                    {SPECIES_LABEL[c.species]} · {c.rescuer!.name}
                  </p>
                  <p className="tnum text-xs text-muted">
                    {eta} · {STATUS_LABEL[c.status]}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
