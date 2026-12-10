"use client";

import { memo, useState } from "react";
import { MapPin, Navigation, Phone } from "lucide-react";
import { setVolunteerOnShift, volunteerAdvance, volunteerRespond, type FieldStep } from "@/lib/store";
import { telHref } from "@/lib/contacts";
import { VEHICLE_LABEL } from "@/lib/dispatch";
import { getScript } from "@/lib/firstAid";
import { useRescuerPosition } from "@/lib/tracking";
import { formatAgo, useNow } from "@/lib/useNow";
import { useIsClient } from "@/lib/useIsClient";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { useVolunteer } from "@/lib/useVolunteer";
import { VEHICLE_OF } from "@/lib/volunteers";
import { isActiveRescue, STATUS_LABEL, type Case } from "@/lib/types";
import LiveMap from "@/components/LiveMap";
import MessageThread from "@/components/MessageThread";
import Switch from "@/components/Switch";
import UrgencyChip from "@/components/UrgencyChip";
import Button, { LinkButton } from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import { VolunteerSkeleton } from "./skeletons";

function Eta({ c }: { c: Case }) {
  const pos = useRescuerPosition(c, 1000);
  if (c.status === "arrived" || pos?.progress === 1) return <>You are at the spot.</>;
  return <>ETA {pos ? pos.etaMinutes : (c.etaMinutes ?? "?")} min</>;
}

// The next step is the big button. "Handed to vet" is the other way to finish, so it stays small.
const NEXT: Partial<Record<Case["status"], { step: FieldStep; label: string }>> = {
  volunteer_assigned: { step: "on_the_way", label: "On the way" },
  on_the_way: { step: "arrived", label: "Arrived" },
  arrived: { step: "rescued", label: "Rescued" },
};

const PAGE = 50;

const HistoryRow = memo(function HistoryRow({ c, now }: { c: Case; now: number | null }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3 text-sm">
      <span className="min-w-0 truncate">
        <span className="font-medium">{c.label}</span> <span className="text-muted">· {c.landmark}</span>
      </span>
      <span className="tnum shrink-0 text-xs text-muted">
        {c.outcome === "handed_to_vet" ? "Handed to vet" : "Rescued"} · {formatAgo(c.updatedAt, now)}
      </span>
    </li>
  );
});

export default function VolunteerDashboard() {
  const { data, session, me, org } = useVolunteer();
  const client = useIsClient();
  const now = useNow(30_000);
  const [err, setErr] = useState("");
  const [shown, setShown] = useState(PAGE);

  // A stable skeleton until the session and the store are both read: no flash, no early redirect.
  if (!client || !data) return <VolunteerSkeleton />;
  if (!session || !me) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-6">
        <EmptyState
          title="Could not find your volunteer account."
          action={
            <LinkButton href="/volunteer/login" variant="primary">
              Log in again
            </LinkButton>
          }
        />
      </div>
    );
  }

  if (me.approval === "pending") {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-6">
        <Card className="text-center">
          <h1 className="text-xl">Waiting for approval</h1>
          <p className="mt-2 text-sm text-muted">
            {org ? org.name : "The organization"} has not approved your request yet. You will see tasks here once it does.
          </p>
        </Card>
      </div>
    );
  }

  const mine = data.cases.filter((c) => c.rescuer?.id === me.id);
  const task = mine.find((c) => isActiveRescue(c.status));
  const history = mine
    .filter((c) => c.status === "rescued" || c.status === "closed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const report = task ? data.reports.find((r) => r.id === task.reportIds[0]) : undefined;
  const script = task ? getScript(task.firstAidScriptId) : null;
  const next = task ? NEXT[task.status] : undefined;
  const canFinish = task && (task.status === "on_the_way" || task.status === "arrived");

  async function run(pr: ({ ok: boolean } & { error?: string }) | Promise<{ ok: boolean } & { error?: string }>) {
    const r = await pr;
    setErr(r.ok ? "" : (r.error ?? "That did not work."));
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Card className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl">{me.name}</h1>
          <p className="text-sm text-muted">
            {org ? org.name : "No organization"} · {VEHICLE_LABEL[VEHICLE_OF[me.vehicle]]} · {me.area}
          </p>
        </div>
        <div className="flex shrink-0 items-center text-sm">
          <span className="hidden sm:inline">{me.onShift ? "On shift" : "Off shift"}</span>
          <Switch on={me.onShift} label={me.onShift ? "On shift" : "Off shift"} onToggle={() => setVolunteerOnShift(me.id, !me.onShift)} />
        </div>
      </Card>

      {!task ? (
        <EmptyState
          title={
            me.onShift
              ? "No task right now. Your organization will assign you when a case comes in near you."
              : "No task right now. You are off shift. Switch on shift to be given tasks."
          }
          action={
            !me.onShift ? (
              <Button variant="primary" onClick={() => setVolunteerOnShift(me.id, true)}>
                Go on shift
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card raised className="border-line-strong">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <UrgencyChip urgency={task.urgency} />
              <h2 className="text-xl">{task.label}</h2>
            </div>
            <span className="text-sm text-muted">{task.volunteerResponse === "pending" ? "New task" : STATUS_LABEL[task.status]}</span>
          </div>

          <p className="mt-2 flex items-center gap-2">
            <ReportedAt at={task.createdAt} />
            <NewBadge at={task.createdAt} />
          </p>
          <p className="mt-3 text-sm">{task.summary}</p>
          <p className="mt-3 flex items-start gap-2 text-sm">
            <span className="mt-0.5 text-muted">
              <Icon as={MapPin} />
            </span>
            <span>
              {task.landmark}
              {task.lat !== undefined && task.lng !== undefined && (
                <span className="tnum block text-xs text-muted">
                  {task.lat.toFixed(5)}, {task.lng.toFixed(5)}
                </span>
              )}
            </span>
          </p>
          {script && (
            <p className="mt-3 rounded-md border border-line bg-surface p-3 text-sm">
              <span className="text-muted">Advice sent to the reporter: </span>
              {script.title}. {script.avoid}
            </p>
          )}

          {task.volunteerResponse === "pending" ? (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="primary" className="min-h-14 text-base" onClick={() => run(volunteerRespond(task.id, me.id, true))}>
                Accept
              </Button>
              <Button className="min-h-14 text-base" onClick={() => run(volunteerRespond(task.id, me.id, false))}>
                Decline
              </Button>
            </div>
          ) : (
            <>
              {next ? (
                <Button variant="primary" block className="mt-4 min-h-14 text-base" onClick={() => run(volunteerAdvance(task.id, me.id, next.step))}>
                  {next.label}
                </Button>
              ) : null}
              {canFinish && (
                <Button block className="mt-2" onClick={() => run(volunteerAdvance(task.id, me.id, "handed_to_vet"))}>
                  Handed to vet
                </Button>
              )}

              <p className="tnum mt-3 text-sm">
                <Eta c={task} />
              </p>

              {/* The citizen's number is only shown once you have accepted the task. */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {report?.reporterContact ? (
                  <LinkButton variant="secondary" href={telHref(report.reporterContact)} icon={<Icon as={Phone} />}>
                    Call
                  </LinkButton>
                ) : (
                  <Button disabled icon={<Icon as={Phone} />}>
                    Call
                  </Button>
                )}
                {task.lat !== undefined && task.lng !== undefined ? (
                  <LinkButton
                    external
                    variant="secondary"
                    href={`https://www.openstreetmap.org/directions?to=${task.lat}%2C${task.lng}`}
                    icon={<Icon as={Navigation} />}
                  >
                    Navigate
                  </LinkButton>
                ) : (
                  <Button disabled icon={<Icon as={Navigation} />}>
                    Navigate
                  </Button>
                )}
              </div>
              {report?.reporterContact ? (
                <p className="mt-2 text-xs text-muted">
                  {report.reporterName ? report.reporterName : "The citizen"} · <span className="tnum">{report.reporterContact}</span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-muted">The reporter did not share a phone number. Use the messages below.</p>
              )}

              {task.lat !== undefined && task.lng !== undefined && task.acceptedAt && (
                <div className="mt-4">
                  <LiveMap c={task} />
                </div>
              )}

              <div className="mt-5 border-t border-line pt-4">
                <SectionTitle className="mb-2">Messages with the reporter</SectionTitle>
                <MessageThread caseId={task.id} me="volunteer" name={me.name} placeholder="Message the reporter" compact />
              </div>
            </>
          )}
          {err && (
            <p role="alert" className="mt-3 text-sm">
              {err}
            </p>
          )}
        </Card>
      )}

      <section>
        <SectionTitle className="mb-2">Task history</SectionTitle>
        {history.length === 0 ? (
          <EmptyState title="Finished tasks appear here." />
        ) : (
          <>
            <ul className="divide-y divide-line rounded-md border border-line bg-surface px-4">
              {history.slice(0, shown).map((c) => (
                <HistoryRow key={c.id} c={c} now={now} />
              ))}
            </ul>
            {history.length > shown && (
              <div className="mt-3 flex justify-center">
                <Button onClick={() => setShown((n) => n + PAGE)}>Show more</Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
