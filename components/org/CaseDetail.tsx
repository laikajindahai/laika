"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { dismissDuplicate, mergeCaseInto, undoMerge, useStore } from "@/lib/store";
import { useNow, formatWait } from "@/lib/useNow";
import { getContact, getOrg, SERVICE_LABEL } from "@/lib/contacts";
import { getScript } from "@/lib/firstAid";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { SPECIES_EMOJI } from "@/lib/triage";
import { STATUS_LABEL, statusRank } from "@/lib/types";
import LiveMap from "@/components/LiveMap";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";
import CaseActions from "./CaseActions";
import DispatchLadder from "./DispatchLadder";
import PipelineButtons from "./PipelineButtons";
import RequestBox from "./RequestBox";
import { HumanConfirmTag, VerificationBadge } from "./badges";
import VerifyButtons from "./VerifyButtons";
import { effectiveLabel } from "@/lib/verify";

export default function CaseDetail({ id }: { id: string }) {
  const data = useStore();
  const now = useNow(1000);
  const router = useRouter();
  if (!data) return <p className="p-6 text-stone-600">Loading…</p>;

  const c = data.cases.find((x) => x.id === id);
  if (!c) {
    return (
      <p className="p-6">
        Case not found.{" "}
        <Link href="/org" className="underline">
          Back to queue
        </Link>
      </p>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const reports = c.reportIds
    .map((rid) => data.reports.find((r) => r.id === rid))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  const report = reports[0];
  const contact = getContact(c.assignedContactId);
  const org = contact ? getOrg(contact.orgId) : undefined;
  const script = getScript(c.firstAidScriptId);
  const loc = report?.location;
  const merged = c.reportIds.length > 1;
  const showMap = c.lat !== undefined && c.lng !== undefined;

  const box = "rounded-lg border border-stone-300 bg-white p-4";
  const h2 = "mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-600";

  return (
    <div className="p-4">
      <Link href="/org" className="text-sm font-semibold text-stone-700 hover:underline">
        ← Back to queue
      </Link>

      <header className="mt-2 flex flex-wrap items-center gap-3">
        <span className="text-3xl">{SPECIES_EMOJI[c.species]}</span>
        <h1 className="text-2xl font-extrabold">{c.label}</h1>
        <UrgencyChip urgency={c.urgency} big />
        <VerificationBadge label={effectiveLabel(c)} />
        {c.needsHumanConfirm && <HumanConfirmTag />}
        {merged && (
          <span className="flex items-center gap-2 rounded bg-stone-200 px-2 py-1 text-xs font-bold">
            Merged: {c.reportIds.length} reports
            <button
              onClick={() => undoMerge(c.id)}
              className="rounded border border-stone-500 bg-white px-2 py-0.5 hover:bg-stone-100"
            >
              Undo merge
            </button>
          </span>
        )}
        <div className="ml-auto flex items-center gap-4">
          <span className="font-mono text-lg font-bold">{formatWait(c.createdAt, now)} wait</span>
          <CaseActions c={c} large />
        </div>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-stone-900 px-3 py-1 text-sm font-bold text-white">{STATUS_LABEL[c.status]}</span>
        <PipelineButtons c={c} />
      </div>

      {c.webSignal && (
        <div className="mt-4 rounded-lg border border-sky-300 bg-sky-50 p-4 text-sm">
          <p>
            <b>Web signal.</b> Collected from {c.webSignal.source} (published{" "}
            {new Date(c.webSignal.publishedAt).toLocaleString()}). It was not reported by a person on the scene, so
            confirm it is real before anyone is sent.
          </p>
          <p className="mt-1 text-stone-700">
            Location is approximate: {c.landmark}
            {c.webSignal.accuracyM ? `, about ${c.webSignal.accuracyM} m` : ""}, confidence{" "}
            {Math.round(c.webSignal.geoConfidence * 100)}%. Language: {c.webSignal.language}. Suggested help:{" "}
            {c.webSignal.route.replace(/_/g, " ")}.
          </p>
        </div>
      )}

      {c.possibleDuplicateOf && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-400 bg-amber-50 p-4">
          <p className="min-w-0 flex-1 text-sm">
            <b>Possible duplicate of #{c.possibleDuplicateOf.caseId}.</b> It is{" "}
            {c.possibleDuplicateOf.distanceM.toFixed(1)} m away and the photo could not be compared, so it was not
            merged automatically. A person decides.
          </p>
          <Link href={`/org/case/${c.possibleDuplicateOf.caseId}`} className="text-sm font-bold underline">
            Open that case
          </Link>
          <button
            onClick={() => {
              const target = c.possibleDuplicateOf!.caseId;
              mergeCaseInto(c.id, target);
              router.push(`/org/case/${target}`);
            }}
            className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white"
          >
            Merge into that case
          </button>
          <button
            onClick={() => dismissDuplicate(c.id)}
            className="rounded-md border border-stone-500 bg-white px-4 py-2 text-sm font-bold"
          >
            Not a duplicate
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-4">
          <section className={box}>
            <h2 className={h2}>Summary (facts only)</h2>
            <p>{c.summary}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {c.parameters.map((p) => (
                <span key={p} className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-900 ring-1 ring-red-200">
                  {p}
                </span>
              ))}
            </div>
            <p className="mt-3 text-sm text-stone-700">
              Confidence {Math.round(c.confidence * 100)}%
              {c.needsHumanConfirm ? " · below 0.75, a human must confirm before dispatch" : ""}
            </p>
          </section>

          <section className={box}>
            <h2 className={h2}>{merged ? `Reports (${reports.length})` : "Photo and report"}</h2>
            <div className="flex flex-col gap-4">
              {reports.map((r, i) => (
                <div key={r.id} className="flex gap-4">
                  <div className="h-32 w-32 shrink-0 overflow-hidden rounded-md bg-stone-200">
                    {r.photoThumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.photoThumb} alt="Reported animal" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-5xl">{SPECIES_EMOJI[c.species]}</span>
                    )}
                  </div>
                  <dl className="min-w-0 text-sm">
                    {i > 0 && <dt className="font-bold text-stone-600">Additional report</dt>}
                    <dt className="font-bold">Reporter note</dt>
                    <dd className="mb-2 text-stone-800">{r.description || "None"}</dd>
                    <dt className="font-bold">Channel · time</dt>
                    <dd className="mb-2">
                      {r.channel} · {new Date(r.createdAt).toLocaleTimeString()}
                    </dd>
                    <dt className="font-bold">Follow-up answers</dt>
                    <dd>
                      {Object.keys(r.answers).length
                        ? Object.entries(r.answers)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(", ")
                        : "None"}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          </section>

          {c.verification && (
            <section className={box}>
              <h2 className={h2}>Why this label</h2>
              <p className="mb-3 text-sm">
                <b>{effectiveLabel(c)}</b> · score {c.verification.score}/100
                {c.verification.decision &&
                  ` · ${c.verification.decision.decision === "genuine" ? "marked genuine" : "flagged as fake"} by ${c.verification.decision.by}`}
              </p>
              <ul className="mb-3 space-y-1.5 text-sm">
                {c.verification.signals.map((sg) => (
                  <li key={sg.id} className="flex gap-2">
                    <span className={sg.passed ? "font-bold text-emerald-700" : "font-bold text-red-700"}>
                      {sg.passed ? "✓" : "✗"}
                    </span>
                    <span>
                      <b>{sg.label}</b> ({sg.points}/{sg.max}) · <span className="text-stone-600">{sg.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <VerifyButtons c={c} large />
            </section>
          )}

          <section className={box}>
            <h2 className={h2}>Location</h2>
            <p className="font-semibold">{c.landmark}</p>
            {loc?.lat !== undefined && loc.lng !== undefined ? (
              <p className="mb-3 text-sm text-stone-700">
                {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
              </p>
            ) : (
              <p className="text-sm text-stone-600">No GPS shared. Landmark only.</p>
            )}
            {showMap && <LiveMap c={c} />}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className={box}>
            <h2 className={h2}>Matched service</h2>
            {org && contact ? (
              <>
                <p className="font-extrabold">{org.name}</p>
                <p className="text-sm text-stone-700">
                  {SERVICE_LABEL[c.serviceType]} · {org.area}
                  {c.serviceDistanceKm !== undefined ? ` · ${c.serviceDistanceKm} km away` : ""}
                </p>
                <p className="text-sm">
                  {contact.name}, {contact.role} · {contact.phone}
                </p>
                <p className="text-xs text-stone-500">Demo contact, fictional number</p>
              </>
            ) : (
              <p>Unassigned</p>
            )}
          </section>

          <section className={box}>
            <h2 className={h2}>Request</h2>
            <RequestBox key={c.id} c={c} report={report} />
          </section>

          <section className={box}>
            <h2 className={h2}>Dispatch</h2>
            {c.rescuer && statusRank(c.status) >= 3 && (
              <p className="mb-3 rounded-lg bg-stone-100 p-3 text-sm">
                <b>{c.rescuer.name}</b> · {VEHICLE_LABEL[c.rescuer.vehicle]} · {c.rescuer.phone}
              </p>
            )}
            <DispatchLadder c={c} />
          </section>

          <section className={box}>
            <h2 className={h2}>Status timeline</h2>
            <Timeline events={animal?.timeline ?? []} showInternal />
          </section>

          <section className={box}>
            <h2 className={h2}>First aid sent to reporter</h2>
            <p className="font-bold">{script.title}</p>
            <ul className="list-disc pl-5 text-sm">
              {script.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
