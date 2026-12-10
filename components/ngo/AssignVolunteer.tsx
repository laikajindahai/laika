"use client";

import { useState } from "react";
import { distanceTo, rankVolunteers } from "@/lib/dispatch";
import { assignVolunteer } from "@/lib/store";
import { volunteerView } from "@/lib/volunteers";
import { isActiveRescue, type Case, type Org, type VolunteerRec } from "@/lib/types";
import Button from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";

// An NGO gives an accepted case to one of ITS OWN volunteers. Off-shift and busy volunteers are
// listed but cannot be picked.
export default function AssignVolunteer({
  c,
  org,
  volunteers,
  cases,
  onDone,
}: {
  c: Case;
  org: Org;
  volunteers: VolunteerRec[];
  cases: Case[];
  onDone?: () => void;
}) {
  const [sel, setSel] = useState("");
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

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

  async function assign() {
    const r = await assignVolunteer(c.id, sel, org.name);
    setErr(r.ok ? "" : r.error);
    if (r.ok) {
      setSent(true);
      setSel("");
      onDone?.();
    }
  }

  return (
    <div>
      <label htmlFor={`vol-${c.id}`} className="mb-1.5 block text-sm font-medium">
        Volunteer
      </label>
      <Select id={`vol-${c.id}`} value={sel} onChange={(e) => setSel(e.target.value)}>
        <option value="">Choose a volunteer</option>
        {mine.map((v) => {
          const view = volunteerView(v);
          const km = c.lat !== undefined ? ` · ${distanceTo(view, c)} km` : "";
          return (
            <option key={v.id} value={v.id} disabled={!usable(v)}>
              {v.name} ({v.vehicle}
              {km}){!v.onShift ? " · off shift" : busyIds.has(v.id) ? " · on a task" : ""}
            </option>
          );
        })}
      </Select>
      {mine.length === 0 && <p className="mt-2 text-xs text-muted">No approved volunteers yet. Approve sign-ups on the Volunteers page.</p>}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={suggest} disabled={mine.length === 0}>
          Suggest best
        </Button>
        <Button variant="primary" onClick={assign} disabled={!sel || sent}>
          Assign
        </Button>
      </div>
      {err && (
        <p role="alert" className="mt-2 text-sm">
          {err}
        </p>
      )}
    </div>
  );
}
