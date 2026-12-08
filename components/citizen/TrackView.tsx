"use client";

import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { addNotification, useAllNotifications } from "@/lib/notifications";
import { useNow, formatAgo } from "@/lib/useNow";
import BellMenu from "@/components/notifications/BellMenu";
import DemoBadge from "@/components/DemoBadge";
import { getScript } from "@/lib/firstAid";
import { getContact, getOrg, SERVICE_LABEL } from "@/lib/contacts";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { useRescuerPosition } from "@/lib/tracking";
import { SPECIES_EMOJI } from "@/lib/triage";
import { PIPELINE_LABEL, statusRank, type Case } from "@/lib/types";
import LiveMap from "@/components/LiveMap";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";

function trackerDone(c: Case): boolean[] {
  const rank = statusRank(c.status);
  return PIPELINE_LABEL.map((_, i) => (i < 2 ? true : i === 2 ? Boolean(c.requestSentAt) : rank >= i));
}

function RescuerCard({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  const r = c.rescuer!;
  const state =
    statusRank(c.status) >= 5 || pos?.progress === 1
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
        href={`tel:${r.phone.replace(/\s/g, "")}`}
        className="mt-3 block rounded-xl bg-emerald-700 py-3 text-center text-lg font-extrabold text-white"
      >
        📞 Call {r.name}
      </a>
      <p className="mt-1 text-xs text-emerald-800">Demo number, not a real phone.</p>
    </section>
  );
}

// The citizen can leave a note for the rescuer. It shows up as an org notification on this case.
function MessagesPanel({ caseId }: { caseId: string }) {
  const [text, setText] = useState("");
  const all = useAllNotifications();
  const now = useNow(30_000);
  const sent = all
    .filter((n) => n.audience === "org" && n.type === "citizen_message" && n.caseId === caseId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function send() {
    const body = text.trim();
    if (!body) return;
    addNotification({ audience: "org", caseId, type: "citizen_message", title: "Message from the reporter", body });
    setText("");
  }

  return (
    <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase text-stone-600">Message the rescuer</h2>
        <DemoBadge />
      </div>
      {sent.length > 0 && (
        <ul className="mb-3 space-y-2">
          {sent.map((m) => (
            <li key={m.id} className="rounded-xl bg-emerald-50 p-3 text-sm">
              <span className="font-bold">You:</span> {m.body}
              <span className="block text-xs text-stone-500">{formatAgo(m.createdAt, now)}</span>
            </li>
          ))}
        </ul>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder="For example: the dog moved to the side lane"
        className="w-full rounded-xl border-2 border-stone-500 bg-white p-3"
      />
      <button
        onClick={send}
        disabled={!text.trim()}
        className="mt-2 w-full rounded-xl bg-stone-950 py-3 text-lg font-extrabold text-white disabled:opacity-40"
      >
        Send
      </button>
      <p className="mt-1 text-xs text-stone-500">Demo: the note goes to the org dashboard in this browser.</p>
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
  const contact = getContact(c.assignedContactId);
  const org = contact ? getOrg(contact.orgId) : undefined;
  const done = trackerDone(c);
  const at = done.indexOf(false);
  const showMap = c.rescuer && c.lat !== undefined;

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

      <p className="rounded-2xl border-2 border-stone-400 bg-white p-4">{c.summary}</p>

      <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold uppercase text-stone-600">Status (live)</h2>
        <ol className="space-y-2">
          {PIPELINE_LABEL.map((label, i) => (
            <li key={label} className="flex items-center gap-3">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold ${
                  done[i]
                    ? "bg-emerald-700 text-white"
                    : i === at
                      ? "animate-pulse bg-amber-500 text-stone-950"
                      : "bg-stone-200 text-stone-500"
                }`}
              >
                {done[i] ? "✓" : i + 1}
              </span>
              <span className={done[i] || i === at ? "font-bold" : "text-stone-500"}>{label}</span>
            </li>
          ))}
        </ol>
      </section>

      {c.rescuer && <RescuerCard c={c} />}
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

      {org && contact && (
        <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
          <h2 className="text-sm font-bold uppercase text-stone-600">Matched service</h2>
          <p className="text-lg font-extrabold">{org.name}</p>
          <p className="text-sm text-stone-700">
            {SERVICE_LABEL[c.serviceType]} · {contact.name} · {contact.phone}
          </p>
          <p className="text-xs text-stone-500">Demo contact, fictional number</p>
        </section>
      )}

      <MessagesPanel caseId={c.id} />

      <section className="rounded-2xl border-2 border-stone-400 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold uppercase text-stone-600">Timeline</h2>
        <Timeline events={animal?.timeline ?? []} />
      </section>
    </div>
  );
}
