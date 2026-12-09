"use client";

import { useState } from "react";
import { distanceTo, rankVolunteers } from "@/lib/dispatch";
import { assignVolunteer } from "@/lib/store";
import { volunteerView } from "@/lib/volunteers";
import { isActiveRescue, type Case, type Org, type VolunteerRec } from "@/lib/types";

// An NGO gives an accepted case to one of ITS OWN volunteers. Off-shift and busy volunteers are
// listed but cannot be picked.
export default function AssignVolunteer({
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
  const [sel, setSel] = useState("");
  const [err, setErr] = useState("");

  const mine = volunteers.filter((v) => v.orgId === org.id && v.approval !== "pending");
  const busyIds = new Set(cases.filter((x) => x.rescuer && isActiveRescue(x.status)).map((x) => x.rescuer!.id));
  const usable = (v: VolunteerRec) => v.onShift && !busyIds.has(v.id);

  function suggest() {
    const best = rankVolunteers(c, mine.filter(usable).map(volunteerView))[0];
    if (best) {
      setSel(best.id);
      setErr("");
    } else {
      setErr("No free volunteer with the right skills. Pick one by hand or wait.");
    }
  }

  function assign() {
    const r = assignVolunteer(c.id, sel, org.name);
    setErr(r.ok ? "" : r.error);
    if (r.ok) setSel("");
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Volunteer"
          value={sel}
          onChange={(e) => setSel(e.target.value)}
          className="min-w-52 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Choose a volunteer…</option>
          {mine.map((v) => {
            const view = volunteerView(v);
            const km = c.lat !== undefined ? ` · ${distanceTo(view, c)} km` : "";
            return (
              <option key={v.id} value={v.id} disabled={!usable(v)}>
                {v.name} ({v.vehicle}{km}){!v.onShift ? " · off shift" : busyIds.has(v.id) ? " · on a task" : ""}
              </option>
            );
          })}
        </select>
        <button
          onClick={suggest}
          className="rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm font-bold hover:bg-stone-100"
        >
          Suggest best
        </button>
        <button
          onClick={assign}
          disabled={!sel}
          className="rounded-lg bg-stone-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
        >
          Assign
        </button>
      </div>
      {err && <p className="mt-1.5 text-sm font-semibold text-red-700">{err}</p>}
    </div>
  );
}
