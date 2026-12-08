"use client";

import { useEffect, useState } from "react";
import { etaMinutes, rankVolunteers, VEHICLE_LABEL } from "@/lib/dispatch";
import { addNotification } from "@/lib/notifications";
import { updateCase } from "@/lib/store";
import { startPoint } from "@/lib/tracking";
import { isOpen, statusRank, type Case, type Volunteer } from "@/lib/types";
import DemoBadge from "@/components/DemoBadge";

const COUNTDOWN = 10; // seconds per rung
const ACCEPT_AFTER = 4; // an accepting rescuer replies 4 seconds into the countdown

type Result = "accepted" | "no_response";
type Phase = "idle" | "running" | "done" | "none";

export default function DispatchLadder({ c }: { c: Case }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [queue, setQueue] = useState<Volunteer[]>([]);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(COUNTDOWN);
  const [results, setResults] = useState<Result[]>([]);

  // Clock: one tick per second while a rung is live.
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [phase, idx]);

  // Rung outcome. For CRITICAL demo cases rung 1 never answers, so escalation is visible.
  useEffect(() => {
    if (phase !== "running") return;
    const v = queue[idx];
    if (!v) return;
    const accepts = !(idx === 0 && c.urgency === "CRITICAL");

    if (accepts && left <= COUNTDOWN - ACCEPT_AFTER) {
      const eta = etaMinutes(v);
      setResults((r) => [...r, "accepted"]);
      setPhase("done");
      const from = c.lat !== undefined && c.lng !== undefined ? startPoint(v.id, v.distanceKm, c.lat, c.lng) : undefined;
      updateCase(
        c.id,
        {
          status: "on_the_way",
          rescuer: { id: v.id, name: v.name, vehicle: v.vehicle, phone: v.phone },
          startLat: from?.lat,
          startLng: from?.lng,
          acceptedAt: new Date().toISOString(),
          etaSeconds: eta * 60,
          etaMinutes: eta,
        },
        `Rescuer assigned: ${v.name}, ETA ${eta} min`,
        "On the way",
      );
    } else if (!accepts && left <= 0) {
      setResults((r) => [...r, "no_response"]);
      updateCase(c.id, {}, { text: `Offered to ${v.name}: no response`, internal: true });
      addNotification({
        audience: "org",
        caseId: c.id,
        type: "rescuer_declined",
        title: `${v.name} did not respond`,
        body: "The offer expired. Moving to the next rescuer on the ladder.",
      });
      if (idx + 1 < queue.length) {
        setIdx(idx + 1);
        setLeft(COUNTDOWN);
      } else {
        setPhase("none");
      }
    }
  }, [left, phase, idx, queue, c.id, c.urgency]);

  function start() {
    const q = rankVolunteers(c);
    setQueue(q);
    setIdx(0);
    setLeft(COUNTDOWN);
    setResults([]);
    if (q.length === 0) {
      setPhase("none");
      return;
    }
    setPhase("running");
    updateCase(
      c.id,
      {
        status: "dispatching",
        rescuer: undefined,
        startLat: undefined,
        startLng: undefined,
        acceptedAt: undefined,
        etaSeconds: undefined,
        etaMinutes: undefined,
      },
      { text: "Dispatch ladder started", internal: true },
    );
  }

  const busy = phase === "running";
  const already = Boolean(c.rescuer) && statusRank(c.status) >= 3 && phase === "idle";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button
          onClick={start}
          disabled={busy || !isOpen(c.status) || statusRank(c.status) >= 5}
          className="rounded-md bg-stone-950 px-5 py-2.5 font-bold text-white disabled:opacity-40"
        >
          {already ? "Dispatch again" : "Dispatch"}
        </button>
        <DemoBadge note="Simulated, no real messages" />
      </div>

      {already && c.rescuer && (
        <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
          Rescuer assigned: {c.rescuer.name}
          {c.etaMinutes ? `, ETA ${c.etaMinutes} min` : ""}
        </p>
      )}

      {phase !== "idle" && (
        <ol className="flex flex-col gap-2">
          {queue.map((v, i) => {
            const result = results[i];
            const live = phase === "running" && i === idx;
            return (
              <li
                key={v.id}
                className={`rounded-lg border p-3 ${
                  result === "accepted"
                    ? "border-emerald-600 bg-emerald-50"
                    : live
                      ? "border-amber-500 bg-amber-50"
                      : i > idx && !result
                        ? "border-stone-200 opacity-50"
                        : "border-stone-200"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">
                      {i + 1}. {v.name}
                    </p>
                    <p className="text-xs text-stone-600">
                      {VEHICLE_LABEL[v.vehicle]} · {v.distanceKm} km · {v.skills.filter((s) => s !== "general").join(", ")}
                    </p>
                  </div>
                  <div className="text-right text-sm font-bold">
                    {result === "accepted" && <span className="text-emerald-800">Accepted, ETA {etaMinutes(v)} min</span>}
                    {result === "no_response" && <span className="text-stone-500">No response</span>}
                    {live && <span className="font-mono text-lg text-amber-800">0:{String(Math.max(0, left)).padStart(2, "0")}</span>}
                  </div>
                </div>
                {live && (
                  <div className="mt-2 h-1.5 rounded-full bg-amber-200">
                    <div
                      className="h-1.5 rounded-full bg-amber-600 transition-all duration-1000 ease-linear"
                      style={{ width: `${(Math.max(0, left) / COUNTDOWN) * 100}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {phase === "none" && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-900">
          No rescuer accepted. Reassign the case or call the matched service directly.
        </p>
      )}
      {phase !== "idle" && (
        <p className="mt-2 text-xs text-stone-500">One person at a time. Never a public broadcast.</p>
      )}
    </div>
  );
}
