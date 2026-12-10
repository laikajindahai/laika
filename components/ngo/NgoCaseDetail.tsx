"use client";

import { Phone } from "lucide-react";
import { telHref } from "@/lib/contacts";
import AiAssessmentCard from "@/components/AiAssessmentCard";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { getScript } from "@/lib/firstAid";
import { effectiveLabel } from "@/lib/verify";
import { VerificationBadge } from "@/components/badges";
import LiveMap from "@/components/LiveMap";
import StatusChip from "@/components/StatusChip";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";
import BackButton from "@/components/ui/BackButton";
import { LinkButton } from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import ActiveCaseCard from "./ActiveCaseCard";
import NgoGate from "./NgoGate";
import OfferCard from "./OfferCard";
import { CaseSkeleton } from "./skeletons";
import type { Org, StoreData } from "@/lib/types";

const WRAP = "mx-auto w-full max-w-5xl px-4 py-6 md:px-6";

function Detail({ id, data, org }: { id: string; data: StoreData; org: Org }) {
  const c = data.cases.find((x) => x.id === id);
  const mine = c && (c.acceptedByOrgId === org.id || c.offers.some((o) => o.orgId === org.id));
  if (!c || !mine) {
    return (
      <div className={WRAP}>
        <EmptyState
          title="This case is not available to your organization."
          action={
            <LinkButton href="/org" variant="primary">
              Back to dashboard
            </LinkButton>
          }
        />
      </div>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const report = data.reports.find((r) => r.id === c.reportIds[0]);
  const script = getScript(c.firstAidScriptId);
  const events = (animal?.timeline ?? []).filter((e) => !e.internal || e.by === org.name);
  const myOffer = c.offers.find((o) => o.orgId === org.id);

  return (
    <div className={WRAP}>
      <BackButton fallback="/org" label="Dashboard" />

      <header className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl">{c.label}</h1>
        <UrgencyChip urgency={c.urgency} />
        <VerificationBadge label={effectiveLabel(c)} />
        <StatusChip status={c.status} />
        <NewBadge at={c.createdAt} />
        <ReportedAt at={c.createdAt} className="ml-auto text-sm text-muted tnum" />
      </header>

      <div className="mt-4 flex flex-col gap-4">
        {c.status === "offered" && myOffer?.state === "pending" && <OfferCard c={c} org={org} orgs={data.orgs} />}
        {c.acceptedByOrgId === org.id && c.status !== "closed" && (
          <ActiveCaseCard c={c} org={org} volunteers={data.volunteers.filter((v) => v.orgId === org.id)} cases={data.cases} />
        )}
        {c.acceptedByOrgId !== org.id && myOffer && myOffer.state !== "pending" && (
          <p className="rounded-md border border-line bg-surface p-3 text-sm text-muted">
            Your offer: <span className="text-fg">{myOffer.state}</span>
            {myOffer.reason ? ` (${myOffer.reason})` : ""}. This case is now with another organization or the platform.
          </p>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <AiAssessmentCard c={c} />

          <Card>
            <SectionTitle className="mb-2">Summary (facts only)</SectionTitle>
            <p className="text-sm">{c.summary}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.parameters.map((p) => (
                <span key={p} className="rounded-full border border-line-strong px-2 py-0.5 text-xs">
                  {p}
                </span>
              ))}
            </div>
          </Card>

          <Card>
            <SectionTitle className="mb-2">Photo and report</SectionTitle>
            <div className="flex gap-4">
              <div className="h-28 w-28 shrink-0 overflow-hidden rounded-md border border-line bg-raised">
                {c.photoThumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photoThumb} alt="Reported animal" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center px-2 text-center text-xs text-muted">No photo</span>
                )}
              </div>
              <p className="text-sm">{report?.description || "No description."}</p>
            </div>
            {/* The citizen's contact is shown only to the organization that accepted the case. */}
            {c.acceptedByOrgId === org.id && (report?.reporterContact || report?.reporterName) && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm">
                <p>
                  <span className="text-muted">Citizen: </span>
                  {report?.reporterName ?? "Name not shared"}
                </p>
                {report?.reporterContact && (
                  <LinkButton variant="secondary" href={telHref(report.reporterContact)} icon={<Icon as={Phone} />}>
                    <span className="tnum">{report.reporterContact}</span>
                  </LinkButton>
                )}
              </div>
            )}
          </Card>

          <Card>
            <SectionTitle className="mb-2">Location</SectionTitle>
            <p className="text-sm">{c.landmark}</p>
            {c.lat !== undefined && c.lng !== undefined && (
              <p className="tnum mb-3 text-xs text-muted">
                {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
              </p>
            )}
            {c.lat !== undefined && <LiveMap c={c} />}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <SectionTitle className="mb-2">First aid sent to the reporter</SectionTitle>
            <p className="text-sm font-medium">{script.title}</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-muted">
              {script.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Card>
          <Card>
            <SectionTitle className="mb-2">Timeline</SectionTitle>
            <Timeline events={events} showInternal />
          </Card>
        </div>
      </div>
    </div>
  );
}

// One case, as an NGO sees it. An NGO can only open a case that was offered to it or that it
// accepted. It sees only the verification badge (never the signals), and only its own part of the
// timeline: other NGOs' answers stay private.
export default function NgoCaseDetail({ id }: { id: string }) {
  return <NgoGate fallback={<CaseSkeleton />}>{({ data, org }) => <Detail id={id} data={data} org={org} />}</NgoGate>;
}
