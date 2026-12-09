"use client";

import { Check, ImageOff, X } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildPlan } from "@/lib/allocator";
import { manualRoute, widenRadius } from "@/lib/offers";
import { confirmTriage, dismissDuplicate, mergeCaseInto, undoMerge, useStore } from "@/lib/store";
import { formatWait, useNow } from "@/lib/useNow";
import { getScript } from "@/lib/firstAid";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { SPECIES_LABEL } from "@/lib/triage";
import { volunteerView } from "@/lib/volunteers";
import { effectiveLabel } from "@/lib/verify";
import { HumanConfirmTag, VerificationBadge } from "@/components/badges";
import LiveMap from "@/components/LiveMap";
import StatusChip from "@/components/StatusChip";
import Timeline from "@/components/Timeline";
import UrgencyChip from "@/components/UrgencyChip";
import AiAssessmentCard from "@/components/AiAssessmentCard";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import BackButton from "@/components/ui/BackButton";
import Button from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Skeleton from "@/components/ui/Skeleton";
import Tabs, { type TabDef } from "@/components/ui/Tabs";
import AllocationPlan from "./AllocationPlan";
import Collapsible from "./Collapsible";
import ReferByPhone from "./ReferByPhone";
import VerifyButtons from "./VerifyButtons";

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "–");

const TABS: TabDef[] = [
  { id: "ai", label: "AI assessment" },
  { id: "ranking", label: "Ranking" },
  { id: "hospitals", label: "Nearby hospitals" },
  { id: "notes", label: "Notes" },
];

export function CaseDetailSkeleton({ panel }: { panel?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className={panel ? "flex flex-col gap-4 p-4" : "mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-6"}>
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

// "Why this order": the allocation plan narrowed to this one case. Computed only while its tab is open.
function RankingTab({ caseId }: { caseId: string }) {
  const data = useStore();
  const planNow = useNow(5000);
  const plan = useMemo(() => {
    if (!data || planNow === null) return null;
    return buildPlan({
      cases: data.cases,
      rescuers: data.volunteers.map(volunteerView),
      kennelsFree: data.orgs.filter((o) => o.verified).reduce((n, o) => n + (o.kennels.total - o.kennels.used), 0),
      now: planNow,
      orgNames: Object.fromEntries(data.orgs.map((o) => [o.id, o.name])),
    });
  }, [data, planNow]);
  const orgNames = useMemo(() => Object.fromEntries((data?.orgs ?? []).map((o) => [o.id, o.name])), [data?.orgs]);
  if (!plan) return <Skeleton className="h-40 w-full" />;
  return <AllocationPlan plan={plan} orgNames={orgNames} caseId={caseId} />;
}

// The full case, for the platform admin: verification signals, duplicates, every NGO's offer and the
// whole timeline. Shared by the right-side panel (variant "panel") and the full page. The
// "Why this label" signals are only shown here.
export default function AdminCaseDetail({
  id,
  variant = "page",
  onOpenCase,
}: {
  id: string;
  variant?: "page" | "panel";
  onOpenCase?: (id: string) => void;
}) {
  const data = useStore();
  const now = useNow(1000);
  const router = useRouter();
  const [route, setRoute] = useState("");
  const [err, setErr] = useState("");
  const panel = variant === "panel";
  const open = (target: string) => (onOpenCase ? onOpenCase(target) : router.push(`/admin/case/${target}`));

  if (!data) return <CaseDetailSkeleton panel={panel} />;

  const c = data.cases.find((x) => x.id === id);
  if (!c) {
    return (
      <div className={panel ? "p-4" : "mx-auto w-full max-w-6xl px-4 py-6 md:px-6"}>
        <EmptyState
          title="Case not found. It may have been cleared or merged."
          action={
            <Link href="/admin/cases" className="text-sm underline">
              Back to cases
            </Link>
          }
        />
      </div>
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

  const left = (
    <div className="flex min-w-0 flex-col gap-4">
      <Card>
        <SectionTitle className="mb-2">Summary (facts only)</SectionTitle>
        <p className="text-sm">{c.summary}</p>
        {c.parameters.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {c.parameters.map((p) => (
              <li key={p} className="rounded-full border border-line-strong px-2 py-0.5 text-xs">
                {p}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
          <span className="tnum">Confidence {Math.round(c.confidence * 100)}%</span>
          {c.needsHumanConfirm && (
            <Button variant="primary" onClick={() => confirmTriage(c.id)}>
              Confirm triage
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle className="mb-2">Organization and volunteer</SectionTitle>
        {acceptedBy ? (
          <p className="text-sm">
            Accepted by <span className="font-medium">{acceptedBy.name}</span> · <span className="tnum">{acceptedBy.phone}</span>
          </p>
        ) : (
          <p className="text-sm text-muted">No organization has accepted this case.</p>
        )}
        {c.rescuer && (
          <p className="tnum mt-1 text-sm">
            Volunteer <span className="font-medium">{c.rescuer.name}</span> · {VEHICLE_LABEL[c.rescuer.vehicle]} · {c.rescuer.phone}
            {c.volunteerResponse === "pending" ? " · has not accepted yet" : ""}
            {c.etaMinutes ? ` · ETA ${c.etaMinutes} min` : ""}
          </p>
        )}
        {canRoute && (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              onClick={() => {
                const r = widenRadius(c.id);
                setErr(r.ok ? "" : r.error);
              }}
            >
              Widen radius
            </Button>
            <Select aria-label="Route to organization" value={route} onChange={(e) => setRoute(e.target.value)} className="sm:w-auto sm:min-w-52">
              <option value="">Route to an organization</option>
              {data.orgs
                .filter((o) => o.verified)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </Select>
            <Button
              variant="primary"
              disabled={!route}
              onClick={() => {
                const r = manualRoute(c.id, route);
                setErr(r.ok ? "" : r.error);
              }}
            >
              Route
            </Button>
          </div>
        )}
        {err && (
          <p role="alert" className="mt-2 text-xs">
            <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-critical align-middle" />
            {err}
          </p>
        )}
      </Card>

      {c.verification && (
        <Card>
          <SectionTitle className="mb-2">Verification</SectionTitle>
          <p className="tnum mb-3 text-sm">
            <span className="font-medium">{effectiveLabel(c)}</span> · score {c.verification.score}/100
            {c.verification.decision &&
              ` · ${c.verification.decision.decision === "genuine" ? "marked genuine" : "flagged as fake"} by ${c.verification.decision.by}`}
          </p>
          <VerifyButtons c={c} />
          <Collapsible title="Why this label" className="mt-3">
            <ul className="space-y-2 text-sm">
              {c.verification.signals.map((sg) => (
                <li key={sg.id} className="flex gap-2">
                  <span className="mt-0.5 shrink-0 text-muted">
                    <Icon as={sg.passed ? Check : X} />
                    <span className="sr-only">{sg.passed ? "Passed" : "Failed"}</span>
                  </span>
                  <span>
                    {sg.label} <span className="tnum text-muted">({sg.points}/{sg.max})</span>
                    <span className="block text-muted">{sg.reason}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Collapsible>
        </Card>
      )}

      <Card>
        <SectionTitle className="mb-3">Timeline</SectionTitle>
        {(animal?.timeline.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">No events yet.</p>
        ) : (
          <Timeline events={animal?.timeline ?? []} showInternal showBy />
        )}
      </Card>

      <Collapsible title={`Offers (${c.offers.length})`} meta={c.offerRadiusKm ? `radius ${c.offerRadiusKm} km` : undefined}>
        {c.offers.length === 0 ? (
          <p className="text-sm text-muted">No offers have been sent.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {c.offers.map((o) => (
              <li key={o.id} className="py-2 first:pt-0 last:pb-0">
                <p className="flex flex-wrap items-center gap-2">
                  {orgName(o.orgId)}
                  <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-muted">{o.state}</span>
                </p>
                <p className="tnum text-xs text-muted">
                  {o.distanceKm !== undefined ? `${o.distanceKm} km · ` : ""}offered {time(o.offeredAt)}
                  {o.decidedAt ? ` · answered ${time(o.decidedAt)}` : ""}
                  {o.reason ? ` · ${o.reason}` : ""}
                  {o.manual ? " · routed by an admin" : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Collapsible>

      <Collapsible title="First aid sent to the reporter">
        <p className="text-sm font-medium">{script.title}</p>
        <ul className="mt-1 list-disc pl-5 text-sm text-muted">
          {script.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </Collapsible>
    </div>
  );

  const right = (
    <Suspense fallback={<Skeleton className="h-48 w-full" />}>
      <Tabs tabs={TABS}>
        {(active) =>
          active === "ai" ? (
            <AiAssessmentCard c={c} />
          ) : active === "ranking" ? (
            <RankingTab caseId={c.id} />
          ) : active === "hospitals" ? (
            <ReferByPhone c={c} />
          ) : (
            <div className="flex flex-col gap-4">
              <Card>
                <SectionTitle className="mb-3">{merged ? `Reports (${reports.length})` : "Report"}</SectionTitle>
                {reports.length === 0 ? (
                  <p className="text-sm text-muted">No report is attached to this case.</p>
                ) : (
                  <div className="flex flex-col gap-4">
                    {reports.map((r, i) => (
                      <div key={r.id} className="flex gap-3">
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-raised text-muted">
                          {r.photoThumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.photoThumb} alt="Reported animal" loading="lazy" className="h-full w-full object-cover" />
                          ) : (
                            <Icon as={ImageOff} />
                          )}
                        </div>
                        <dl className="min-w-0 text-sm">
                          {i > 0 && <dt className="text-xs text-muted">Additional report</dt>}
                          <dt className="text-xs text-muted">Reporter note</dt>
                          <dd className="mb-2">{r.description || "None"}</dd>
                          <dt className="text-xs text-muted">Channel · time · phone</dt>
                          <dd className="tnum mb-2 break-words">
                            {r.channel} · {time(r.createdAt)} · {r.reporterContact ?? "not shared"}
                            {r.photoName ? ` · ${r.photoName}` : " · no photo"}
                          </dd>
                          <dt className="text-xs text-muted">Follow-up answers</dt>
                          <dd>
                            {Object.keys(r.answers).length
                              ? Object.entries(r.answers).map(([k, v]) => `${k}: ${v}`).join(", ")
                              : "None"}
                          </dd>
                        </dl>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
              <Card>
                <SectionTitle className="mb-2">Location</SectionTitle>
                <p className="text-sm">{c.landmark}</p>
                {c.lat !== undefined && c.lng !== undefined ? (
                  <p className="tnum text-xs text-muted">
                    {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
                  </p>
                ) : (
                  <p className="text-xs text-muted">No GPS shared. Landmark only.</p>
                )}
                {c.lat !== undefined && (
                  <Collapsible title="Map" className="mt-3">
                    <LiveMap c={c} />
                  </Collapsible>
                )}
              </Card>
            </div>
          )
        }
      </Tabs>
    </Suspense>
  );

  return (
    <div className={panel ? "flex flex-col gap-4 p-4" : "mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-6"}>
      {!panel && <BackButton fallback="/admin/cases" label="Back to cases" />}

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-xl">
            {SPECIES_LABEL[c.species]}
            <span className="text-muted"> · {c.label}</span>
          </h1>
          <NewBadge at={c.createdAt} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <StatusChip status={c.status} />
          <VerificationBadge label={effectiveLabel(c)} />
          {c.needsHumanConfirm && <HumanConfirmTag />}
          {merged && (
            <span className="flex items-center gap-2 text-xs text-muted">
              <span className="tnum">Merged: {c.reportIds.length} reports</span>
              <Button className="min-h-11 px-3 text-xs" onClick={() => undoMerge(c.id)}>
                Undo merge
              </Button>
            </span>
          )}
        </div>
        <p className="tnum text-sm text-muted">
          {formatWait(c.createdAt, now)} old · <ReportedAt at={c.createdAt} className="tnum" />
        </p>
      </header>

      {c.possibleDuplicateOf && (
        <div className="flex flex-col gap-3 rounded-md border border-line-strong bg-raised p-4">
          <p className="text-sm">
            <span className="font-medium">Possible duplicate of #{c.possibleDuplicateOf.caseId}.</span>{" "}
            <span className="tnum text-muted">
              It is {c.possibleDuplicateOf.distanceM.toFixed(1)} m away
            </span>
            <span className="text-muted"> and the photo could not be compared, so it was not merged automatically. A person decides.</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => open(c.possibleDuplicateOf!.caseId)}>Open that case</Button>
            <Button
              variant="primary"
              onClick={() => {
                const target = c.possibleDuplicateOf!.caseId;
                mergeCaseInto(c.id, target);
                open(target);
              }}
            >
              Confirm merge
            </Button>
            <Button onClick={() => dismissDuplicate(c.id)}>Not a duplicate</Button>
          </div>
        </div>
      )}

      {panel ? (
        <>
          {left}
          {right}
        </>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {left}
          <div className="min-w-0">{right}</div>
        </div>
      )}
    </div>
  );
}
