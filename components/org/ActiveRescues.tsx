"use client";

import Link from "next/link";
import { rescuerPosition } from "@/lib/tracking";
import { SPECIES_LABEL } from "@/lib/triage";
import { isOpen, STATUS_LABEL, statusRank, type Case } from "@/lib/types";
import ActivePinsMap from "@/components/maps/ActivePinsMap";

// A small overview map of open cases (pins coloured by urgency), and the cases with a rescuer on
// the way or on site (assigned, on the way, arrived).
export default function ActiveRescues({ cases, now }: { cases: Case[]; now: number | null }) {
  const active = cases.filter((c) => c.rescuer && statusRank(c.status) >= 3 && statusRank(c.status) <= 5);
  const pins = cases.filter((c) => isOpen(c.status) && c.lat !== undefined && c.lng !== undefined);
  if (pins.length === 0 && active.length === 0) return null;

  return (
    <section>
      <h2 className="mb-3 text-lg font-extrabold">Active rescues</h2>
      {pins.length > 0 && (
        <div className="mb-4">
          <ActivePinsMap cases={pins} />
        </div>
      )}
      {active.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {active.map((c) => {
            const pos = now === null ? null : rescuerPosition(c, now);
            const eta =
              statusRank(c.status) >= 5 || pos?.progress === 1
                ? "On site"
                : pos
                  ? `ETA ${pos.etaMinutes} min`
                  : `ETA ${c.etaMinutes ?? "?"} min`;
            return (
              <Link
                key={c.id}
                href={`/org/case/${c.id}`}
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
