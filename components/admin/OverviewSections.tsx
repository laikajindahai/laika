"use client";

import { useMemo } from "react";
import { buildPlan } from "@/lib/allocator";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { volunteerView } from "@/lib/volunteers";
import { isOpen } from "@/lib/types";
import ActiveRescues from "./ActiveRescues";
import AllocationPlan from "./AllocationPlan";
import Collapsible from "./Collapsible";
import ResourceStrip from "./ResourceStrip";
import { reviewQueues } from "./queues";

// The secondary Overview sections. Loaded after the first paint (dynamic import), and the allocation
// plan is computed here, so the main Overview does not re-render every 5 seconds for it.
export default function OverviewSections() {
  const data = useStore();
  const planNow = useNow(5000);
  const plan = useMemo(() => {
    if (!data || planNow === null) return null;
    return buildPlan({
      cases: data.cases,
      rescuers: data.volunteers.map(volunteerView),
      kennelsFree: data.orgs.filter((o) => o.verified).reduce((n, o) => n + (o.kennels.total - o.kennels.used), 0),
      now: planNow,
      orgNames: Object.fromEntries(data.orgs.map((o) => [o.id, o.name])),
    });
  }, [data, planNow]);
  const orgNames = useMemo(() => Object.fromEntries((data?.orgs ?? []).map((o) => [o.id, o.name])), [data?.orgs]);
  if (!data) return null;
  const open = data.cases.filter((c) => isOpen(c.status)).length;
  const offered = data.cases.filter((c) => c.status === "offered").length;
  const unaccepted = reviewQueues(data.cases).unaccepted.length;
  return (
    <div className="flex flex-col gap-3">
      <Collapsible title="Allocation plan" meta="Advisory. Approve to assign.">
        <AllocationPlan plan={plan} orgNames={orgNames} />
      </Collapsible>
      <Collapsible title="Resources">
        <ResourceStrip activeCases={open} plan={plan} waitingForNgo={offered} unaccepted={unaccepted} />
      </Collapsible>
      <Collapsible title="Rescues in progress">
        <ActiveRescues cases={data.cases} now={planNow} />
      </Collapsible>
    </div>
  );
}
