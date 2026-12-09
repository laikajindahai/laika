"use client";

import { memo } from "react";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import Link from "next/link";
import { closeCase, unassignVolunteer } from "@/lib/store";
import { useRescuerPosition } from "@/lib/tracking";
import { statusRank, type Case, type Org, type VolunteerRec } from "@/lib/types";
import { effectiveLabel } from "@/lib/verify";
import { VerificationBadge } from "@/components/badges";
import StatusChip from "@/components/StatusChip";
import UrgencyChip from "@/components/UrgencyChip";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import AssignVolunteer from "./AssignVolunteer";

export function Eta({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  if (statusRank(c.status) >= 6 || pos?.progress === 1) return <>on site</>;
  return <>ETA {pos ? pos.etaMinutes : (c.etaMinutes ?? "?")} min</>;
}

// A case this NGO accepted. It shows what is next: assign a volunteer, wait for them, follow the
// rescue, or close the case.
function ActiveCaseCard({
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
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <Link href={`/ngo/case/${c.id}`} className="text-base font-medium hover:underline">
            {c.label}
          </Link>
          <VerificationBadge label={effectiveLabel(c)} />
        </div>
        <StatusChip status={c.status} />
      </div>
      <p className="mt-2 text-sm text-muted">{c.landmark}</p>
      <p className="mt-1 flex items-center gap-2">
        <ReportedAt at={c.createdAt} />
        <NewBadge at={c.createdAt} />
      </p>

      {c.status === "accepted" && (
        <div className="mt-4 border-t border-line pt-4">
          <AssignVolunteer c={c} org={org} volunteers={volunteers} cases={cases} />
        </div>
      )}

      {c.status === "volunteer_assigned" && c.rescuer && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
          <p>
            <span className="font-medium">{c.rescuer.name}</span>{" "}
            {c.volunteerResponse === "accepted" ? "accepted and will set off soon." : "has not answered yet."}
          </p>
          {c.volunteerResponse !== "accepted" && (
            <Button onClick={() => unassignVolunteer(c.id, org.name)}>Take off task</Button>
          )}
        </div>
      )}

      {(c.status === "on_the_way" || c.status === "arrived") && c.rescuer && (
        <p className="mt-4 border-t border-line pt-4 text-sm">
          <span className="font-medium">{c.rescuer.name}</span> is {c.status === "arrived" ? "at the spot" : "on the way"} ·{" "}
          <span className="tnum">
            <Eta c={c} />
          </span>
        </p>
      )}

      {c.status === "rescued" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
          <p>{c.outcome === "handed_to_vet" ? "Handed to a vet." : "Rescued."} Close the case when everything is done.</p>
          <Button variant="primary" onClick={() => closeCase(c.id, org.name)}>
            Close case
          </Button>
        </div>
      )}
    </Card>
  );
}

export default memo(ActiveCaseCard);
