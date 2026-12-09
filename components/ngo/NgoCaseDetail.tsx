"use client";

import { telHref } from "@/lib/contacts";
import AiAssessmentCard from "@/components/AiAssessmentCard";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import Link from "next/link";
import { useNgo } from "@/lib/useNgo";
import { getScript } from "@/lib/firstAid";
import { SPECIES_EMOJI } from "@/lib/triage";
import { effectiveLabel } from "@/lib/verify";
import { VerificationBadge } from "@/components/badges";
import LiveMap from "@/components/LiveMap";
import StatusChip from "@/components/StatusChip";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";
import ActiveCaseCard from "./ActiveCaseCard";
import OfferCard from "./OfferCard";

// One case, as an NGO sees it. An NGO can only open a case that was offered to it or that it
// accepted. It sees only the verification badge (never the signals), and only its own part of the
// timeline: other NGOs' answers stay private.
export default function NgoCaseDetail({ id }: { id: string }) {
  const { data, org } = useNgo();
  if (!data || !org) return <p className="p-6 text-stone-600">Loading…</p>;

  const c = data.cases.find((x) => x.id === id);
  const mine = c && (c.acceptedByOrgId === org.id || c.offers.some((o) => o.orgId === org.id));
  if (!c || !mine) {
    return (
      <p className="p-6">
        This case is not available to your organization.{" "}
        <Link href="/ngo" className="underline">
          Back to dashboard
        </Link>
      </p>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const report = data.reports.find((r) => r.id === c.reportIds[0]);
  const script = getScript(c.firstAidScriptId);
  const events = (animal?.timeline ?? []).filter((e) => !e.internal || e.by === org.name);
  const myOffer = c.offers.find((o) => o.orgId === org.id);
  const box = "rounded-lg border border-stone-300 bg-white p-4";
  const h2 = "mb-2 text-xs font-extrabold uppercase tracking-wide text-stone-600";

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-6">
      <Link href="/ngo" className="text-sm font-semibold text-stone-700 hover:underline">
        ← Back to dashboard
      </Link>

      <header className="mt-2 flex flex-wrap items-center gap-3">
        <span className="text-3xl">{SPECIES_EMOJI[c.species]}</span>
        <h1 className="text-2xl font-extrabold">{c.label}</h1>
        <UrgencyChip urgency={c.urgency} big />
        <VerificationBadge label={effectiveLabel(c)} />
        <StatusChip status={c.status} />
        <NewBadge at={c.createdAt} />
        <ReportedAt at={c.createdAt} className="ml-auto text-sm font-semibold text-stone-600" />
      </header>

      <div className="mt-4 flex flex-col gap-4">
        {c.status === "offered" && myOffer?.state === "pending" && <OfferCard c={c} org={org} orgs={data.orgs} />}
        {c.acceptedByOrgId === org.id && c.status !== "closed" && (
          <ActiveCaseCard c={c} org={org} volunteers={data.volunteers.filter((v) => v.orgId === org.id)} cases={data.cases} />
        )}
        {c.acceptedByOrgId !== org.id && myOffer && myOffer.state !== "pending" && (
          <p className="rounded-lg bg-stone-100 p-3 text-sm text-stone-700">
            Your offer: <b>{myOffer.state}</b>
            {myOffer.reason ? ` (${myOffer.reason})` : ""}. This case is now with another organization or the platform.
          </p>
        )}
      </div>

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
          </section>

          <section className={box}>
            <h2 className={h2}>Photo and report</h2>
            <div className="flex gap-4">
              <div className="h-28 w-28 shrink-0 overflow-hidden rounded-md bg-stone-200">
                {c.photoThumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photoThumb} alt="Reported animal" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-5xl">{SPECIES_EMOJI[c.species]}</span>
                )}
              </div>
              <p className="text-sm text-stone-800">{report?.description || "No description."}</p>
            </div>
            {/* The citizen's contact is shown only to the organization that accepted the case. */}
            {c.acceptedByOrgId === org.id && (report?.reporterContact || report?.reporterName) && (
              <p className="mt-3 text-sm">
                Citizen: <b>{report?.reporterName ?? "Name not shared"}</b>
                {report?.reporterContact && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={telHref(report.reporterContact)} className="font-semibold underline">
                      📞 {report.reporterContact}
                    </a>
                  </>
                )}
              </p>
            )}
          </section>

          <section className={box}>
            <h2 className={h2}>Location</h2>
            <p className="font-semibold">{c.landmark}</p>
            {c.lat !== undefined && c.lng !== undefined && (
              <p className="mb-3 text-sm text-stone-700">
                {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
              </p>
            )}
            {c.lat !== undefined && <LiveMap c={c} />}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className={box}>
            <h2 className={h2}>First aid sent to the reporter</h2>
            <p className="font-bold">{script.title}</p>
            <ul className="list-disc pl-5 text-sm">
              {script.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
          <section className={box}>
            <h2 className={h2}>Timeline</h2>
            <Timeline events={events} showInternal />
          </section>
        </div>
      </div>
    </div>
  );
}
