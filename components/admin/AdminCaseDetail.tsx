"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { manualRoute, widenRadius } from "@/lib/offers";
import { confirmTriage, dismissDuplicate, mergeCaseInto, undoMerge, useStore } from "@/lib/store";
import { formatWait, useNow } from "@/lib/useNow";
import { getScript } from "@/lib/firstAid";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { SPECIES_EMOJI } from "@/lib/triage";
import { effectiveLabel } from "@/lib/verify";
import { HumanConfirmTag, VerificationBadge } from "@/components/badges";
import LiveMap from "@/components/LiveMap";
import StatusChip from "@/components/StatusChip";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";
import AiAssessmentCard from "@/components/AiAssessmentCard";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import ReferByPhone from "./ReferByPhone";
import VerifyButtons from "./VerifyButtons";

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "–");

// The full case, for the platform admin: verification signals, duplicates, every NGO's offer and the
// whole timeline. This is the only place the "Why this label" signals are shown.
export default function AdminCaseDetail({ id }: { id: string }) {
  const data = useStore();
  const now = useNow(1000);
  const router = useRouter();
  const [route, setRoute] = useState("");
  const [err, setErr] = useState("");
  if (!data) return <p className="p-6 text-stone-600">Loading…</p>;

  const c = data.cases.find((x) => x.id === id);
  if (!c) {
    return (
      <p className="p-6">
        Case not found.{" "}
        <Link href="/admin" className="underline">
          Back to overview
        </Link>
      </p>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const reports = c.reportIds
    .map((rid) => data.reports.find((r) => r.id === rid))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  const acceptedBy = data.orgs.find((o) => o.id === c.acceptedByOrgId);
  const orgName = (oid: string) => data.orgs.find((o) => o.id === oid)?.name ?? oid;
  const script = getScript(c.firstAidScriptId);
  const merged = c.reportIds.length > 1;
  const canRoute = c.status === "unaccepted" || c.status === "offered" || c.status === "verified";
  const box = "rounded-lg border border-stone-300 bg-white p-4";
  const h2 = "mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-600";

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <Link href="/admin" className="text-sm font-semibold text-stone-700 hover:underline">
        ← Back to overview
      </Link>

      <header className="mt-2 flex flex-wrap items-center gap-3">
        <span className="text-3xl">{SPECIES_EMOJI[c.species]}</span>
        <h1 className="text-2xl font-extrabold">{c.label}</h1>
        <UrgencyChip urgency={c.urgency} big />
        <VerificationBadge label={effectiveLabel(c)} />
        {c.needsHumanConfirm && <HumanConfirmTag />}
        <StatusChip status={c.status} />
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
        <NewBadge at={c.createdAt} />
        <span className="ml-auto text-right"><span className="block font-mono text-lg font-bold">{formatWait(c.createdAt, now)} old</span><ReportedAt at={c.createdAt} className="text-sm text-stone-600" /></span>
      </header>

      {c.possibleDuplicateOf && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-400 bg-amber-50 p-4">
          <p className="min-w-0 flex-1 text-sm">
            <b>Possible duplicate of #{c.possibleDuplicateOf.caseId}.</b> It is {c.possibleDuplicateOf.distanceM.toFixed(1)} m
            away and the photo could not be compared, so it was not merged automatically. A person decides.
          </p>
          <Link href={`/admin/case/${c.possibleDuplicateOf.caseId}`} className="text-sm font-bold underline">
            Open that case
          </Link>
          <button
            onClick={() => {
              const target = c.possibleDuplicateOf!.caseId;
              mergeCaseInto(c.id, target);
              router.push(`/admin/case/${target}`);
            }}
            className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white"
          >
            Confirm merge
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
          <AiAssessmentCard c={c} />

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
            <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-stone-700">
              Confidence {Math.round(c.confidence * 100)}%
              {c.needsHumanConfirm && (
                <button
                  onClick={() => confirmTriage(c.id)}
                  className="rounded-md bg-stone-950 px-3 py-1 text-xs font-bold text-white"
                >
                  Confirm triage
                </button>
              )}
            </p>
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
            <h2 className={h2}>{merged ? `Reports (${reports.length})` : "Photo and report"}</h2>
            <div className="flex flex-col gap-4">
              {reports.map((r, i) => (
                <div key={r.id} className="flex gap-4">
                  <div className="h-28 w-28 shrink-0 overflow-hidden rounded-md bg-stone-200">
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
                    <dt className="font-bold">Channel · time · phone</dt>
                    <dd className="mb-2">
                      {r.channel} · {time(r.createdAt)} · {r.reporterContact ?? "not shared"}
                      {r.photoName ? ` · ${r.photoName}` : " · no photo"}
                    </dd>
                    <dt className="font-bold">Follow-up answers</dt>
                    <dd>
                      {Object.keys(r.answers).length
                        ? Object.entries(r.answers).map(([k, v]) => `${k}: ${v}`).join(", ")
                        : "None"}
                    </dd>
                  </dl>
                </div>
              ))}
            </div>
          </section>

          <section className={box}>
            <h2 className={h2}>Location</h2>
            <p className="font-semibold">{c.landmark}</p>
            {c.lat !== undefined && c.lng !== undefined ? (
              <p className="mb-3 text-sm text-stone-700">
                {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
              </p>
            ) : (
              <p className="text-sm text-stone-600">No GPS shared. Landmark only.</p>
            )}
            {c.lat !== undefined && <LiveMap c={c} />}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className={box}>
            <h2 className={h2}>Organization and volunteer</h2>
            {acceptedBy ? (
              <p className="text-sm">
                Accepted by <b>{acceptedBy.name}</b> · {acceptedBy.phone}
              </p>
            ) : (
              <p className="text-sm text-stone-600">No organization has accepted this case.</p>
            )}
            {c.rescuer && (
              <p className="mt-1 text-sm">
                Volunteer <b>{c.rescuer.name}</b> · {VEHICLE_LABEL[c.rescuer.vehicle]} · {c.rescuer.phone}
                {c.volunteerResponse === "pending" ? " · has not accepted yet" : ""}
                {c.etaMinutes ? ` · ETA ${c.etaMinutes} min` : ""}
              </p>
            )}
          </section>

          <section className={box}>
            <h2 className={h2}>Offers{c.offerRadiusKm ? ` · radius ${c.offerRadiusKm} km` : ""}</h2>
            {c.offers.length === 0 ? (
              <p className="text-sm text-stone-600">No offers have been sent.</p>
            ) : (
              <ul className="mb-3 divide-y divide-stone-100 text-sm">
                {c.offers.map((o) => (
                  <li key={o.id} className="py-1.5">
                    <p className="font-semibold">
                      {orgName(o.orgId)}
                      <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs">{o.state}</span>
                    </p>
                    <p className="text-xs text-stone-600">
                      {o.distanceKm !== undefined ? `${o.distanceKm} km · ` : ""}offered {time(o.offeredAt)}
                      {o.decidedAt ? ` · answered ${time(o.decidedAt)}` : ""}
                      {o.reason ? ` · ${o.reason}` : ""}
                      {o.manual ? " · routed by an admin" : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {canRoute && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    const r = widenRadius(c.id);
                    setErr(r.ok ? "" : r.error);
                  }}
                  className="rounded-md border border-stone-500 bg-white px-3 py-1.5 text-xs font-bold hover:bg-stone-100"
                >
                  Widen radius
                </button>
                <select
                  aria-label="Route to organization"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Route to an organization…</option>
                  {data.orgs
                    .filter((o) => o.verified)
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                </select>
                <button
                  disabled={!route}
                  onClick={() => {
                    const r = manualRoute(c.id, route);
                    setErr(r.ok ? "" : r.error);
                  }}
                  className="rounded-md bg-stone-950 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Route
                </button>
              </div>
            )}
            {err && <p className="mt-1 text-xs font-semibold text-red-700">{err}</p>}
          </section>

          <ReferByPhone c={c} />

          <section className={box}>
            <h2 className={h2}>Timeline (everything)</h2>
            <Timeline events={animal?.timeline ?? []} showInternal showBy />
          </section>

          <section className={box}>
            <h2 className={h2}>First aid sent to the reporter</h2>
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
