"use client";

import Link from "next/link";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { decideVolunteer, setVolunteerOnShift } from "@/lib/store";
import { useNgo } from "@/lib/useNgo";
import { VEHICLE_OF } from "@/lib/volunteers";
import { isActiveRescue, type VolunteerRec } from "@/lib/types";
import Switch from "@/components/Switch";

// This organization's volunteers. New sign-ups appear as requests to approve or decline. Only approved
// volunteers can be assigned, and volunteers of other organizations are never listed.
export default function NgoVolunteersPage() {
  const { data, org } = useNgo();
  if (!data || !org) return <p className="p-8 text-stone-500">Loading…</p>;

  const all = data.volunteers.filter((v) => v.orgId === org.id);
  const pending = all.filter((v) => v.approval === "pending");
  const mine = all.filter((v) => v.approval !== "pending");
  const task = (id: string) => data.cases.find((c) => c.rescuer?.id === id && isActiveRescue(c.status));

  const details = (v: VolunteerRec) => (
    <>
      <p className="font-extrabold">{v.name}</p>
      <p className="text-sm text-stone-600">
        {v.phone} · {v.area} · {VEHICLE_LABEL[VEHICLE_OF[v.vehicle]]}
      </p>
      <p className="text-sm text-stone-600">
        {v.days.length === 7 ? "Every day" : v.days.join(", ")} · {v.from} to {v.to} · {v.languages.join(", ")}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {[...v.skills, ...v.animals].map((s) => (
          <span key={s} className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
            {s}
          </span>
        ))}
      </div>
    </>
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Your volunteers</h1>
      <p className="mb-6 text-sm text-stone-500">
        Volunteers sign up at /volunteer/register and ask to join your organization. Only approved, on-shift volunteers
        can be assigned to a case.
      </p>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-extrabold">Join requests ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            No pending requests.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-amber-300 bg-white p-5">
                <div className="min-w-0">{details(v)}</div>
                <div className="flex gap-2">
                  <button onClick={() => decideVolunteer(v.id, true)} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">
                    Approve
                  </button>
                  <button onClick={() => decideVolunteer(v.id, false)} className="rounded-lg border border-red-700 px-4 py-2 text-sm font-bold text-red-800">
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="mb-3 text-lg font-extrabold">Approved volunteers ({mine.length})</h2>
      {mine.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No approved volunteers yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {mine.map((v) => {
            const t = task(v.id);
            return (
              <li key={v.id} className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
                <div className="min-w-0">
                  {details(v)}
                  {t && (
                    <p className="mt-2 text-sm">
                      On a task:{" "}
                      <Link href={`/ngo/case/${t.id}`} className="font-semibold underline">
                        {t.label}, {t.landmark}
                      </Link>
                    </p>
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm font-bold">
                  {v.onShift ? "On shift" : "Off shift"}
                  <Switch on={v.onShift} label={`On shift: ${v.name}`} onToggle={() => setVolunteerOnShift(v.id, !v.onShift)} />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
