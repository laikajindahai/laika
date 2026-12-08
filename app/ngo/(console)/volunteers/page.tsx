"use client";

import Link from "next/link";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { setVolunteerOnShift } from "@/lib/store";
import { useNgo } from "@/lib/useNgo";
import { VEHICLE_OF } from "@/lib/volunteers";
import { isActiveRescue } from "@/lib/types";
import Switch from "@/components/Switch";

// This NGO's own volunteers, with an on-shift toggle. Volunteers of other NGOs are never listed.
export default function NgoVolunteersPage() {
  const { data, org } = useNgo();
  if (!data || !org) return <p className="p-8 text-stone-500">Loading…</p>;

  const mine = data.volunteers.filter((v) => v.orgId === org.id);
  const task = (id: string) => data.cases.find((c) => c.rescuer?.id === id && isActiveRescue(c.status));

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Your volunteers</h1>
      <p className="mb-6 text-sm text-stone-500">
        Only on-shift volunteers can be assigned to a case. Volunteers sign up at /volunteer/register and pick
        your NGO.
      </p>

      {mine.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No volunteers have joined your NGO yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {mine.map((v) => {
            const t = task(v.id);
            return (
              <li key={v.id} className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
                <div className="min-w-0">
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
