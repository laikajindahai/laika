"use client";

import { seedVolunteers } from "@/lib/mockData";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { setVolunteerOnShift, useRegisteredVolunteers } from "@/lib/volunteers";

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-stone-400"}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

export default function VolunteersPage() {
  const volunteers = useRegisteredVolunteers();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Volunteers</h1>
      <p className="mb-6 text-sm text-stone-500">
        On-shift volunteers join the dispatch ladder. Nobody off shift is offered a case.
      </p>

      <h2 className="mb-3 text-lg font-extrabold">Registered ({volunteers.length})</h2>
      {volunteers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          Nobody has registered in this browser yet. Volunteers sign up at /volunteer/register.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {volunteers.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
              <div className="min-w-0">
                <p className="font-extrabold">{v.name}</p>
                <p className="text-sm text-stone-600">
                  {v.phone} · {v.area} · {v.vehicle === "none" ? "No vehicle" : v.vehicle}
                </p>
                <p className="text-sm text-stone-600">
                  {v.days.join(", ")} · {v.from} to {v.to} · {v.languages.join(", ")}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {v.skills.map((s) => (
                    <span key={s} className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-bold">
                {v.onShift ? "On shift" : "Off shift"}
                <Switch on={v.onShift} label={`On shift: ${v.name}`} onToggle={() => setVolunteerOnShift(v.id, !v.onShift)} />
              </label>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-3 mt-10 text-lg font-extrabold">Demo rescuers</h2>
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
        {seedVolunteers.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
            <span>
              <b>{v.name}</b> · {VEHICLE_LABEL[v.vehicle]} · {v.phone}
            </span>
            <span className={v.onShift ? "font-bold text-emerald-800" : "text-stone-500"}>
              {v.onShift ? "On shift" : "Off shift"}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
