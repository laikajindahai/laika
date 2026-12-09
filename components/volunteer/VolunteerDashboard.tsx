"use client";

import { useState } from "react";
import { setVolunteerOnShift, volunteerAdvance, volunteerRespond, type FieldStep } from "@/lib/store";
import { telHref } from "@/lib/contacts";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { getScript } from "@/lib/firstAid";
import { SPECIES_EMOJI } from "@/lib/triage";
import { useRescuerPosition } from "@/lib/tracking";
import { formatAgo, useNow } from "@/lib/useNow";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { useVolunteer } from "@/lib/useVolunteer";
import { VEHICLE_OF } from "@/lib/volunteers";
import { isActiveRescue, type Case } from "@/lib/types";
import LiveMap from "@/components/LiveMap";
import MessageThread from "@/components/MessageThread";
import Switch from "@/components/Switch";
import UrgencyChip from "@/components/UrgencyChip";

function Eta({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  if (c.status === "arrived" || pos?.progress === 1) return <>You are at the spot.</>;
  return <>ETA {pos ? pos.etaMinutes : (c.etaMinutes ?? "?")} min</>;
}

const STEPS: { step: FieldStep; label: string; enabledFor: string[] }[] = [
  { step: "on_the_way", label: "On the way", enabledFor: ["volunteer_assigned"] },
  { step: "arrived", label: "Arrived", enabledFor: ["on_the_way"] },
  { step: "rescued", label: "Rescued", enabledFor: ["on_the_way", "arrived"] },
  { step: "handed_to_vet", label: "Handed to vet", enabledFor: ["on_the_way", "arrived"] },
];

export default function VolunteerDashboard() {
  const { data, me, org } = useVolunteer();
  const now = useNow(30_000);
  const [err, setErr] = useState("");

  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;
  if (!me) return <p className="p-8 text-stone-600">Could not find your volunteer account. Please log in again.</p>;

  if (me.approval === "pending") {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-6 py-8">
        <section className="rounded-xl border-2 border-amber-300 bg-white p-6 text-center">
          <p className="text-3xl">⏳</p>
          <h1 className="mt-1 text-xl font-extrabold">Waiting for approval</h1>
          <p className="text-sm text-stone-600">
            {org ? org.name : "The organization"} has not approved your request yet. You will see tasks here once it does.
          </p>
        </section>
      </main>
    );
  }

  const mine = data.cases.filter((c) => c.rescuer?.id === me.id);
  const task = mine.find((c) => isActiveRescue(c.status));
  const history = mine
    .filter((c) => c.status === "rescued" || c.status === "closed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const report = task ? data.reports.find((r) => r.id === task.reportIds[0]) : undefined;
  const script = task ? getScript(task.firstAidScriptId) : null;
  const box = "rounded-xl border border-stone-200 bg-white p-5";

  function run(r: { ok: boolean } & { error?: string }) {
    setErr(r.ok ? "" : (r.error ?? "That did not work."));
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
      <div className={`${box} flex items-center justify-between gap-4`}>
        <div>
          <h1 className="text-2xl font-extrabold">{me.name}</h1>
          <p className="text-sm text-stone-600">
            {org ? org.name : "No organization"} · {VEHICLE_LABEL[VEHICLE_OF[me.vehicle]]} · {me.area}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-bold">
          {me.onShift ? "On shift" : "Off shift"}
          <Switch on={me.onShift} label="On shift" onToggle={() => setVolunteerOnShift(me.id, !me.onShift)} />
        </label>
      </div>

      {!task ? (
        <section className={`${box} text-center`}>
          <p className="text-3xl">🐾</p>
          <h2 className="mt-1 text-lg font-extrabold">No task right now</h2>
          <p className="text-sm text-stone-600">
            {me.onShift
              ? "You are on shift. Your organization will assign you when a case comes in near you."
              : "You are off shift. Switch on shift to be given tasks."}
          </p>
        </section>
      ) : (
        <section className={`${box} border-2 border-stone-950`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <UrgencyChip urgency={task.urgency} big />
              <h2 className="text-xl font-extrabold">
                {SPECIES_EMOJI[task.species]} {task.label}
              </h2>
            </div>
            <span className="text-sm font-semibold text-stone-600">
              {task.volunteerResponse === "pending" ? "New task" : task.status.replace(/_/g, " ")}
            </span>
          </div>

          <p className="mt-2"><ReportedAt at={task.createdAt} className="text-sm text-stone-600" /> <NewBadge at={task.createdAt} /></p>
          <p className="mt-3">{task.summary}</p>
          <p className="mt-1 text-sm text-stone-700">📍 {task.landmark}</p>
          {task.lat !== undefined && task.lng !== undefined && (
            <p className="text-xs text-stone-500">
              {task.lat.toFixed(5)}, {task.lng.toFixed(5)}
            </p>
          )}
          {script && (
            <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
              <b>Advice sent to the reporter:</b> {script.title}. {script.avoid}
            </p>
          )}

          {task.volunteerResponse === "pending" ? (
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => run(volunteerRespond(task.id, me.id, true))}
                className="flex-1 rounded-xl bg-emerald-700 py-3 text-lg font-extrabold text-white"
              >
                Accept
              </button>
              <button
                onClick={() => run(volunteerRespond(task.id, me.id, false))}
                className="flex-1 rounded-xl border-2 border-red-700 bg-white py-3 text-lg font-extrabold text-red-800"
              >
                Decline
              </button>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STEPS.map((s) => (
                  <button
                    key={s.step}
                    onClick={() => run(volunteerAdvance(task.id, me.id, s.step))}
                    disabled={!s.enabledFor.includes(task.status)}
                    className="rounded-xl border-2 border-stone-950 bg-white py-3 font-extrabold disabled:opacity-30"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <p className="mt-3 text-sm font-semibold">
                <Eta c={task} />
              </p>

              {/* The citizen's number is only shown once you have accepted the task. */}
              {report?.reporterContact ? (
                <a
                  href={telHref(report.reporterContact)}
                  className="mt-3 block rounded-xl bg-emerald-700 py-3 text-center text-lg font-extrabold text-white"
                >
                  📞 Call {report.reporterName ? report.reporterName : "the citizen"} · {report.reporterContact}
                </a>
              ) : (
                <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-700">
                  The reporter did not share a phone number. Use the messages below.
                </p>
              )}

              {task.lat !== undefined && task.lng !== undefined && task.acceptedAt && (
                <div className="mt-4">
                  <LiveMap c={task} />
                </div>
              )}

              <div className="mt-5 border-t border-stone-200 pt-4">
                <h3 className="mb-2 text-sm font-extrabold uppercase text-stone-600">Messages with the reporter</h3>
                <MessageThread caseId={task.id} me="volunteer" name={me.name} placeholder="Message the reporter" compact />
              </div>
            </>
          )}
          {err && <p className="mt-3 text-sm font-semibold text-red-700">{err}</p>}
        </section>
      )}

      <section className={box}>
        <h2 className="mb-3 text-lg font-extrabold">Task history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-stone-500">Finished tasks appear here.</p>
        ) : (
          <ul className="divide-y divide-stone-200">
            {history.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span>
                  {SPECIES_EMOJI[c.species]} <b>{c.label}</b> · {c.landmark}
                </span>
                <span className="shrink-0 text-stone-600">
                  {c.outcome === "handed_to_vet" ? "Handed to vet" : "Rescued"} · {formatAgo(c.updatedAt, now)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
