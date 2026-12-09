"use client";

import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import Link from "next/link";
import { closeCase, unassignVolunteer } from "@/lib/store";
import { SPECIES_EMOJI } from "@/lib/triage";
import { useRescuerPosition } from "@/lib/tracking";
import { statusRank, type Case, type Org, type VolunteerRec } from "@/lib/types";
import { effectiveLabel } from "@/lib/verify";
import { VerificationBadge } from "@/components/badges";
import StatusChip from "@/components/StatusChip";
import UrgencyChip from "@/components/UrgencyChip";
import AssignVolunteer from "./AssignVolunteer";

function Eta({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  if (statusRank(c.status) >= 6 || pos?.progress === 1) return <>on site</>;
  return <>ETA {pos ? pos.etaMinutes : (c.etaMinutes ?? "?")} min</>;
}

// A case this NGO accepted. It shows what is next: assign a volunteer, wait for them, follow the
// rescue, or close the case.
export default function ActiveCaseCard({
  c,
  org,
  volunteers,
  cases,
}: {
  c: Case;
  org: Org;
  volunteers: VolunteerRec[];
  cases: Case[];
}) {
  return (
    <article className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <Link href={`/ngo/case/${c.id}`} className="font-extrabold hover:underline">
            {SPECIES_EMOJI[c.species]} {c.label}
          </Link>
          <VerificationBadge label={effectiveLabel(c)} />
        </div>
        <StatusChip status={c.status} />
      </div>
      <p className="mt-1 text-sm text-stone-600">{c.landmark}</p>
      <p className="mt-0.5 flex items-center gap-2"><ReportedAt at={c.createdAt} /><NewBadge at={c.createdAt} /></p>

      {c.status === "accepted" && <AssignVolunteer c={c} org={org} volunteers={volunteers} cases={cases} />}

      {c.status === "volunteer_assigned" && c.rescuer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>
            <b>{c.rescuer.name}</b> {c.volunteerResponse === "accepted" ? "accepted and will set off soon." : "has not answered yet."}
          </p>
          {c.volunteerResponse !== "accepted" && (
            <button
              onClick={() => unassignVolunteer(c.id, org.name)}
              className="rounded-md border border-stone-400 px-3 py-1.5 text-xs font-bold hover:bg-stone-100"
            >
              Take off task
            </button>
          )}
        </div>
      )}

      {(c.status === "on_the_way" || c.status === "arrived") && c.rescuer && (
        <p className="mt-3 text-sm">
          <b>{c.rescuer.name}</b> is {c.status === "arrived" ? "at the spot" : "on the way"} · <Eta c={c} />
        </p>
      )}

      {c.status === "rescued" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>{c.outcome === "handed_to_vet" ? "Handed to a vet." : "Rescued."} Close the case when everything is done.</p>
          <button
            onClick={() => closeCase(c.id, org.name)}
            className="rounded-md bg-stone-950 px-4 py-1.5 text-xs font-bold text-white"
          >
            Close case
          </button>
        </div>
      )}
    </article>
  );
}
