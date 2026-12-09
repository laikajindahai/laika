"use client";

import Link from "next/link";
import { memo } from "react";
import type { Plan } from "@/lib/allocator";
import { assignVolunteer, reassignVolunteer } from "@/lib/store";
import UrgencyChip from "@/components/UrgencyChip";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SectionTitle } from "@/components/ui/Card";

// The AI allocation plan across NGOs, and the cases waiting for a volunteer. A case is only planned
// once an NGO has accepted it, and only ever with a volunteer of that NGO. Nothing changes until an
// admin approves it (tiered autonomy, PRD 37). With `caseId` it shows only that case ("Why this order").
function AllocationPlan({ plan, orgNames, caseId }: { plan: Plan | null; orgNames: Record<string, string>; caseId?: string }) {
  if (!plan) return null;

  const assignments = caseId ? plan.assignments.filter((a) => a.caseId === caseId) : plan.assignments;
  const waiting = caseId ? plan.waiting.filter((w) => w.caseId === caseId) : plan.waiting;
  const preemptions = caseId ? plan.preemptions.filter((p) => p.forCaseId === caseId || p.fromCaseId === caseId) : plan.preemptions;
  const scored = caseId ? plan.scored.findIndex((s) => s.c.id === caseId) : -1;

  function approveAll() {
    for (const a of assignments) assignVolunteer(a.caseId, a.rescuer.id, "Admin");
  }

  return (
    <div className="flex flex-col gap-6">
      {caseId && (
        <div className="text-sm">
          {scored >= 0 ? (
            <p>
              <span className="tnum">Rank {scored + 1} of {plan.scored.length}</span>, score <span className="tnum">{plan.scored[scored].score}</span>.{" "}
              <span className="text-muted">{plan.scored[scored].reason}</span>
            </p>
          ) : (
            <p className="text-muted">This case is not in the current ranking. Only open cases are ranked.</p>
          )}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <SectionTitle>AI allocation plan (advisory)</SectionTitle>
            <p className="mt-1 text-sm text-muted">
              For cases an organization has accepted. Highest score first, one case per volunteer, volunteers of that organization only. Nothing
              happens until you approve.
            </p>
          </div>
          <Button variant="primary" onClick={approveAll} disabled={assignments.length === 0}>
            {caseId ? "Approve" : "Approve all"}
          </Button>
        </div>

        {preemptions.map((p) => (
          <div key={p.id} className="rounded-md border border-line-strong bg-raised p-4">
            <p className="text-sm font-medium">Suggested reassignment, needs your approval</p>
            <p className="mt-1 text-sm text-muted">{p.reason}</p>
            <p className="mt-1 text-sm">
              Move <span className="font-medium">{p.rescuer.name}</span> from {p.fromLabel} to {p.forLabel}.
            </p>
            <Button className="mt-3" onClick={() => reassignVolunteer(p.fromCaseId, p.forCaseId, p.rescuer.id, "Admin")}>
              Approve reassign
            </Button>
          </div>
        ))}

        {assignments.length === 0 ? (
          <EmptyState title="No assignments to propose right now." />
        ) : (
          <ol className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
            {assignments.map((a, i) => (
              <li key={a.caseId} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="tnum w-5 text-sm text-muted">{i + 1}</span>
                  <UrgencyChip urgency={a.urgency} />
                  <Link href={`/admin/case/${a.caseId}`} className="min-w-0 flex-1 text-sm hover:underline">
                    {a.caseLabel}
                  </Link>
                  <span className="tnum text-sm">
                    {a.rescuer.name} ({orgNames[a.orgId] ?? "Organization"}), ETA {a.etaMinutes} min
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted sm:ml-8">{a.reason}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <SectionTitle>Waiting for resources{waiting.length ? ` (${waiting.length})` : ""}</SectionTitle>
          <p className="mt-1 text-sm text-muted">Accepted cases that cannot be given a volunteer yet, and why.</p>
        </div>
        {waiting.length === 0 ? (
          <EmptyState title="Nothing is waiting." />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
            {waiting.map((w) => (
              <li key={w.caseId} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <UrgencyChip urgency={w.urgency} />
                  <Link href={`/admin/case/${w.caseId}`} className="min-w-0 flex-1 text-sm hover:underline">
                    {w.caseLabel}
                  </Link>
                </div>
                <p className="mt-1 text-sm text-muted">{w.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default memo(AllocationPlan);
