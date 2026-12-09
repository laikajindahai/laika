"use client";

import { memo } from "react";
import Link from "next/link";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { decideVolunteer, setVolunteerOnShift } from "@/lib/store";
import { VEHICLE_OF } from "@/lib/volunteers";
import { isActiveRescue, type Case, type VolunteerRec } from "@/lib/types";
import NgoGate from "@/components/ngo/NgoGate";
import { ListPageSkeleton } from "@/components/ngo/skeletons";
import Switch from "@/components/Switch";
import Button from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";

function Details({ v }: { v: VolunteerRec }) {
  return (
    <>
      <p className="text-base font-medium">{v.name}</p>
      <p className="tnum text-sm text-muted">
        {v.phone} · {v.area} · {VEHICLE_LABEL[VEHICLE_OF[v.vehicle]]}
      </p>
      <p className="tnum text-sm text-muted">
        {v.days.length === 7 ? "Every day" : v.days.join(", ")} · {v.from} to {v.to} · {v.languages.join(", ")}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {[...v.skills, ...v.animals].map((s) => (
          <span key={s} className="rounded-full border border-line-strong px-2 py-0.5 text-xs">
            {s}
          </span>
        ))}
      </div>
    </>
  );
}

const PendingRow = memo(function PendingRow({ v }: { v: VolunteerRec }) {
  return (
    <li>
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <Details v={v} />
        </div>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => decideVolunteer(v.id, true)}>
            Approve
          </Button>
          <Button onClick={() => decideVolunteer(v.id, false)}>Decline</Button>
        </div>
      </Card>
    </li>
  );
});

const ApprovedRow = memo(function ApprovedRow({ v, task }: { v: VolunteerRec; task?: Case }) {
  return (
    <li>
      <Card className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Details v={v} />
          {task && (
            <p className="mt-2 text-sm">
              <span className="text-muted">On a task: </span>
              <Link href={`/ngo/case/${task.id}`} className="text-orange underline">
                {task.label}, {task.landmark}
              </Link>
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 text-sm">
          <span className="hidden sm:inline">{v.onShift ? "On shift" : "Off shift"}</span>
          <Switch on={v.onShift} label={`On shift: ${v.name}`} onToggle={() => setVolunteerOnShift(v.id, !v.onShift)} />
        </div>
      </Card>
    </li>
  );
});

// This organization's volunteers. New sign-ups appear as requests to approve or decline. Only approved
// volunteers can be assigned, and volunteers of other organizations are never listed.
export default function NgoVolunteersPage() {
  return (
    <NgoGate fallback={<ListPageSkeleton />}>
      {({ data, org }) => {
        const all = data.volunteers.filter((v) => v.orgId === org.id);
        const pending = all.filter((v) => v.approval === "pending");
        const mine = all.filter((v) => v.approval !== "pending");
        const task = (id: string) => data.cases.find((c) => c.rescuer?.id === id && isActiveRescue(c.status));
        return (
          <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
            <h1 className="text-2xl">Your volunteers</h1>
            <p className="mb-6 mt-1 text-sm text-muted">
              Volunteers sign up and ask to join your organization. Only approved, on-shift volunteers can be assigned to a case.
            </p>

            <section className="mb-8">
              <SectionTitle className="mb-3">Join requests ({pending.length})</SectionTitle>
              {pending.length === 0 ? (
                <EmptyState title="No pending requests." />
              ) : (
                <ul className="flex flex-col gap-3">
                  {pending.map((v) => (
                    <PendingRow key={v.id} v={v} />
                  ))}
                </ul>
              )}
            </section>

            <section>
              <SectionTitle className="mb-3">Approved volunteers ({mine.length})</SectionTitle>
              {mine.length === 0 ? (
                <EmptyState title="No approved volunteers yet." />
              ) : (
                <ul className="flex flex-col gap-3">
                  {mine.map((v) => (
                    <ApprovedRow key={v.id} v={v} task={task(v.id)} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        );
      }}
    </NgoGate>
  );
}
