"use client";

import ReportedAt from "@/components/ReportedAt";
import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { setExtraToken } from "@/lib/backend";
import { useStore } from "@/lib/store";
import { getScript } from "@/lib/firstAid";
import { telHref } from "@/lib/contacts";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { useRescuerPosition } from "@/lib/tracking";
import { CITIZEN_STEPS, citizenLabel, citizenRank, type Case } from "@/lib/types";
import BellMenu from "@/components/notifications/BellMenu";
import NearbyContacts from "@/components/citizen/NearbyContacts";
import LiveMap from "@/components/LiveMap";
import MessageThread from "@/components/MessageThread";
import Timeline from "@/components/Timeline";
import BackButton from "@/components/ui/BackButton";
import { LinkButton } from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Skeleton from "@/components/ui/Skeleton";
import { Dot } from "@/components/ui/Badge";

// Reserves the same height as the loaded page so nothing shifts.
export function TrackSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4 p-5">
      <Skeleton className="h-11 w-24" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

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
    <Card>
      <SectionTitle>Your rescuer</SectionTitle>
      <p className="mt-1 text-xl font-medium">{r.name}</p>
      <p className="text-sm text-muted tnum">
        {VEHICLE_LABEL[r.vehicle]}
        {state && ` · ${state}`}
      </p>
      <LinkButton href={telHref(r.phone)} variant="primary" block className="mt-3" icon={<Icon as={Phone} />}>
        Call {r.name}
      </LinkButton>
      <p className="mt-2 text-xs text-muted">Demo number, not a real phone.</p>
    </Card>
  );
}

// `id` is the report's tracking token (from the link). The server sends this case only to a device that
// filed it or that holds its token; anything else is "Report not found".
export default function TrackView({ id }: { id: string }) {
  const data = useStore();
  const [askedFor, setAskedFor] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void setExtraToken(id).then(() => {
      if (live) setAskedFor(id);
    });
    return () => {
      live = false;
      void setExtraToken(null);
    };
  }, [id]);
  if (!data || askedFor !== id) return <TrackSkeleton />;

  const c = data.cases.find((x) => x.access?.some((a) => a.token === id)) ?? data.cases.find((x) => x.id === id);
  if (!c) {
    return (
      <div className="flex flex-col gap-4 p-5">
        <BackButton fallback="/" label="Home" />
        <EmptyState
          title="Report not found"
          action={
            <LinkButton href="/" variant="secondary">
              Back home
            </LinkButton>
          }
        />
      </div>
    );
  }

  const animal = data.animals.find((a) => a.id === c.animalId);
  const script = getScript(c.firstAidScriptId);
  const ngo = data.orgs.find((o) => o.id === c.acceptedByOrgId);
  const rank = citizenRank(c.status);
  const volunteerKnown = c.rescuer && c.volunteerResponse === "accepted";
  const showMap = volunteerKnown && c.lat !== undefined && Boolean(c.acceptedAt);
  const finished = rank === CITIZEN_STEPS.length - 1;

  return (
    <div className="flex flex-col gap-4 p-5 pb-safe">
      <div className="flex items-center justify-between">
        <BackButton fallback="/" label="Home" />
        <BellMenu audience="citizen" />
      </div>

      <section>
        <p className="flex items-center gap-2 text-sm text-muted">
          <Dot tone={finished ? "success" : "watch"} />
          <span className="text-fg">{citizenLabel(c.status)}</span>
        </p>
        <h1 className="mt-1 text-2xl font-medium">{c.label}</h1>
        <p className="mt-1 text-xs text-muted tnum">Case {c.id}</p>
        <ReportedAt at={c.createdAt} label="Reported at" className="text-xs text-muted tnum" />
      </section>

      {c.summary && <p className="rounded-md border border-line bg-surface p-4 text-sm">{c.summary}</p>}

      {volunteerKnown && <RescuerCard c={c} />}
      {showMap && <LiveMap c={c} />}

      {ngo && (
        <Card>
          <SectionTitle>Help found</SectionTitle>
          <p className="mt-1 text-base font-medium">{ngo.name}</p>
          <p className="text-sm text-muted">{ngo.serviceArea}</p>
          <LinkButton variant="secondary" href={telHref(ngo.phone)} block className="mt-3" icon={<Icon as={Phone} />}>
            Call {ngo.name}
          </LinkButton>
          <p className="mt-2 text-xs text-muted">Demo contact, fictional number.</p>
        </Card>
      )}

      <Card>
        <SectionTitle className="mb-3">Status</SectionTitle>
        <ol className="flex flex-col gap-2">
          {CITIZEN_STEPS.map((label, i) => {
            const done = i < rank || (i === rank && finished);
            const current = i === rank && !finished;
            return (
              <li key={label} className="flex items-center gap-3 text-sm" aria-current={current ? "step" : undefined}>
                <span
                  aria-hidden
                  className={`h-2 w-2 shrink-0 rounded-full ${done ? "bg-success" : current ? "bg-fg animate-pulse-soft" : "bg-line-strong"}`}
                />
                <span className={done || current ? "text-fg" : "text-muted"}>
                  {label}
                  {i === 2 && ngo ? `: ${ngo.name}` : ""}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      <NearbyContacts lat={c.lat} lng={c.lng} />

      <Card raised>
        <SectionTitle>While you wait</SectionTitle>
        <h2 className="mt-1 text-base font-medium">{script.title}</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          {script.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="mt-3 text-sm font-medium">{script.avoid}</p>
      </Card>

      {volunteerKnown && (
        <Card>
          <SectionTitle className="mb-2">Message the rescuer</SectionTitle>
          <MessageThread caseId={c.id} me="citizen" name="Reporter" placeholder="For example: the dog moved to the side lane" />
        </Card>
      )}

      <Card>
        <SectionTitle className="mb-3">Timeline</SectionTitle>
        {animal && animal.timeline.some((t) => !t.internal) ? (
          <Timeline events={animal.timeline} />
        ) : (
          <p className="text-sm text-muted">Updates will appear here.</p>
        )}
      </Card>
    </div>
  );
}
