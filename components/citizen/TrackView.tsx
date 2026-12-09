"use client";

import ReportedAt from "@/components/ReportedAt";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { getScript } from "@/lib/firstAid";
import { telHref } from "@/lib/contacts";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { useRescuerPosition } from "@/lib/tracking";
import { SPECIES_EMOJI } from "@/lib/triage";
import { CITIZEN_STEPS, citizenRank, type Case } from "@/lib/types";
import BellMenu from "@/components/notifications/BellMenu";
import LiveMap from "@/components/LiveMap";
import MessageThread from "@/components/MessageThread";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";

// The citizen sees simplified steps only. Never the internal lifecycle, offers or verification.
function RescuerCard({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  const r = c.rescuer!;
  const state =
    c.status === "arrived" || pos?.progress === 1
      ? "Arrived"
      : pos
        ? `ETA ${pos.etaMinutes} min`
        : c.etaMinutes
          ? `ETA ${c.etaMinutes} min`
          : "";
  return (
    <section className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4">
      <h2 className="text-sm font-bold uppercase text-emerald-900">Your rescuer</h2>
      <p className="text-xl font-extrabold">{r.name}</p>
      <p className="text-sm text-emerald-950">
        {VEHICLE_LABEL[r.vehicle]} · {r.phone} {state && `· ${state}`}
      </p>
      <a
        href={telHref(r.phone)}
        className="mt-3 block rounded-xl bg-emerald-700 py-3 text-center text-lg font-extrabold text-white"
      >
        📞 Call {r.name}
      </a>
      <p className="mt-1 text-xs text-emerald-800">Demo number, not a real phone.</p>
    </section>
  );
}

export default function TrackView({ id }: { id: string }) {
  const data = useStore();
  if (!data) return <p className="p-5">Loading…</p>;

  const c = data.cases.find((x) => x.id === id);
  if (!c) {
    return (
      <div className="p-5">
        <p className="mb-3 font-bold">We cannot find this report on this device.</p>
        <Link href="/" className="underline">
          Back home
        </Link>
      </div>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const script = getScript(c.firstAidScriptId);
  const ngo = data.orgs.find((o) => o.id === c.acceptedByOrgId);
  const rank = citizenRank(c.status);
  const volunteerKnown = c.rescuer && c.volunteerResponse === "accepted";
  const showMap = volunteerKnown && c.lat !== undefined && Boolean(c.acceptedAt);

  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm font-bold text-stone-700 underline">
          ← Home
        </Link>
        <BellMenu audience="citizen" />
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-2xl font-extrabold">
          {SPECIES_EMOJI[c.species]} {c.label}
        </p>
        <UrgencyChip urgency={c.urgency} big />
      </div>

      <ReportedAt at={c.createdAt} label="Reported at" className="text-sm font-semibold text-stone-700" />

      <p className="rounded-2xl border-2 border-stone-400 bg-white p-4">{c.summary}</p>

      <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold uppercase text-stone-600">Status (live)</h2>
        <ol className="space-y-2">
          {CITIZEN_STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-3">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold ${
                  i <= rank && (i < rank || rank === CITIZEN_STEPS.length - 1)
                    ? "bg-emerald-700 text-white"
                    : i === rank
                      ? "animate-pulse bg-amber-500 text-stone-950"
                      : "bg-stone-200 text-stone-500"
                }`}
              >
                {i <= rank && (i < rank || rank === CITIZEN_STEPS.length - 1) ? "✓" : i + 1}
              </span>
              <span className={i <= rank ? "font-bold" : "text-stone-500"}>
                {label}
                {i === 2 && ngo ? `: ${ngo.name}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {ngo && (
        <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
          <h2 className="text-sm font-bold uppercase text-stone-600">Help found</h2>
          <p className="text-lg font-extrabold">{ngo.name}</p>
          <p className="text-sm text-stone-700">
            {ngo.serviceArea} · {ngo.phone}
          </p>
          <p className="text-xs text-stone-500">Demo contact, fictional number</p>
        </section>
      )}

      {volunteerKnown && <RescuerCard c={c} />}
      {showMap && <LiveMap c={c} />}

      <section className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4">
        <h2 className="text-lg font-extrabold text-emerald-950">While you wait: {script.title}</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-emerald-950">
          {script.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="mt-2 font-bold text-red-800">{script.avoid}</p>
      </section>

      {volunteerKnown && (
        <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
          <h2 className="mb-2 text-sm font-bold uppercase text-stone-600">Message the rescuer</h2>
          <MessageThread
            caseId={c.id}
            me="citizen"
            name="Reporter"
            placeholder="For example: the dog moved to the side lane"
          />
        </section>
      )}

      <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold uppercase text-stone-600">Timeline</h2>
        <Timeline events={animal?.timeline ?? []} />
      </section>
    </div>
  );
}
