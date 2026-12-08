"use client";

import Link from "next/link";
import type { Plan } from "@/lib/allocator";
import { assignRescuer, reassignRescuer, simulateSurge } from "@/lib/store";
import DemoBadge from "@/components/DemoBadge";
import UrgencyChip from "@/components/UrgencyChip";

// The AI allocation plan and the cases waiting for resources. Nothing changes until a person
// approves it (tiered autonomy, PRD 37).
export default function AllocationPlan({ plan }: { plan: Plan | null }) {
  if (!plan) return null;

  function approveAll() {
    for (const a of plan!.assignments) assignRescuer(a.caseId, a.rescuer);
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">AI allocation plan</h2>
            <p className="text-sm text-stone-500">Highest score first. Each rescuer takes one case at a time.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => simulateSurge()}
              className="rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm font-bold hover:bg-stone-100"
            >
              Simulate surge
            </button>
            <DemoBadge />
            <button
              onClick={approveAll}
              disabled={plan.assignments.length === 0}
              className="rounded-lg bg-stone-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              Approve all
            </button>
          </div>
        </div>

        {plan.preemptions.map((p) => (
          <div key={p.id} className="mb-3 rounded-xl border border-amber-400 bg-amber-50 p-4">
            <p className="text-sm font-extrabold text-amber-950">Suggested reassignment · needs your approval</p>
            <p className="mt-1 text-sm text-amber-950">{p.reason}</p>
            <p className="mt-1 text-sm text-stone-700">
              Move <b>{p.rescuer.name}</b> from {p.fromLabel} to {p.forLabel}.
            </p>
            <button
              onClick={() => reassignRescuer(p.fromCaseId, p.forCaseId, p.rescuer)}
              className="mt-3 rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white"
            >
              Approve reassign
            </button>
          </div>
        ))}

        {plan.assignments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            No assignments to propose right now.
          </p>
        ) : (
          <ol className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {plan.assignments.map((a, i) => (
              <li key={a.caseId} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-5 text-sm font-bold text-stone-400">{i + 1}</span>
                  <UrgencyChip urgency={a.urgency} />
                  <Link href={`/org/case/${a.caseId}`} className="min-w-0 flex-1 font-semibold hover:underline">
                    {a.caseLabel}
                  </Link>
                  <span className="text-sm font-bold">
                    → {a.rescuer.name} · ETA {a.etaMinutes} min
                  </span>
                </div>
                <p className="ml-8 mt-1 text-sm text-stone-600">{a.reason}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-extrabold">Waiting for resources{plan.waiting.length ? ` (${plan.waiting.length})` : ""}</h2>
        <p className="mb-3 text-sm text-stone-500">Cases that cannot be given a rescuer yet, and why.</p>
        {plan.waiting.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            Nothing is waiting.
          </p>
        ) : (
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {plan.waiting.map((w) => (
              <li key={w.caseId} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <UrgencyChip urgency={w.urgency} />
                  <Link href={`/org/case/${w.caseId}`} className="min-w-0 flex-1 font-semibold hover:underline">
                    {w.caseLabel}
                  </Link>
                </div>
                <p className="mt-1 text-sm text-stone-600">{w.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
