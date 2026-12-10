"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { PROFILE_LABEL, type ProfileName } from "@/lib/dispatchConfig";
import {
  FACTOR_KEYS,
  FACTOR_LABEL,
  moveQueued,
  orgDispatchState,
  pauseDispatch,
  resumeDispatch,
  sendToOrg,
  widenAndRerank,
  type OrgDispatchState,
} from "@/lib/autoDispatch";
import { ORG_KIND_LABEL, type Case, type Org } from "@/lib/types";
import Badge, { type Tone } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

const STATE_TONE: Record<OrgDispatchState, Tone> = {
  Queued: "neutral",
  Sent: "watch",
  Seen: "watch",
  Declined: "neutral",
  "Timed out": "neutral",
  Taken: "neutral",
  Accepted: "success",
  Passed: "neutral",
};

// One short line for the summary card.
export function DispatchStatusLine({ c }: { c: Case }) {
  const dp = c.dispatch;
  if (!dp) return null;
  const sent = dp.ranked.filter((r) => r.sentWave !== undefined).length;
  const text =
    dp.phase === "ranking"
      ? "AI analyzing organizations"
      : dp.phase === "exhausted"
        ? "No eligible organization"
        : `${sent} of ${dp.ranked.length} organizations asked, radius ${dp.radiusKm} km`;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
      <span className={dp.phase === "ranking" ? "animate-pulse-soft" : undefined}>Dispatch: {text}</span>
      {dp.paused && <Badge tone="high">Paused</Badge>}
    </p>
  );
}

// Admin overrides. Dispatch is automatic; these are the exceptions, and each one is logged.
export function OverrideMenu({ c, orgs }: { c: Case; orgs: Org[] }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const dp = c.dispatch;
  const canAct = c.status === "unaccepted" || c.status === "offered" || c.status === "verified";
  const queued = dp ? dp.ranked.filter((r) => r.sentWave === undefined) : [];
  const nameOf = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;

  async function done(pr: ({ ok: true } | { ok: false; error: string }) | Promise<{ ok: true } | { ok: false; error: string }>, okText: string) {
    const r = await pr;
    toast(r.ok ? okText : r.error);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!canAct && !dp}>
        Override
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Override dispatch">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">Dispatch runs by itself. Every change here is written to the timeline.</p>

          {dp && (
            <div className="flex flex-wrap gap-2">
              {dp.paused ? (
                <Button variant="primary" onClick={() => done(resumeDispatch(c.id), "Dispatch resumed.")}>
                  Resume dispatch
                </Button>
              ) : (
                <Button onClick={() => done(pauseDispatch(c.id), "Dispatch paused. No new offers go out.")} disabled={dp.phase === "exhausted"}>
                  Pause dispatch
                </Button>
              )}
              <Button onClick={() => done(widenAndRerank(c.id), "Radius widened and organizations re-ranked.")} disabled={!canAct || c.status === "verified"}>
                Widen radius and re-rank
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor={`send-${c.id}`} className="text-sm font-medium">
              Send to an organization
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select id={`send-${c.id}`} value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Choose one</option>
                {orgs
                  .filter((o) => o.verified)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </Select>
              <Button
                variant="primary"
                disabled={!target || !canAct}
                onClick={() => {
                  void sendToOrg(c.id, target).then((r) => {
                    void done(r, `Sent to ${nameOf(target)}.`);
                    if (r.ok) setTarget("");
                  });
                }}
              >
                Send
              </Button>
            </div>
          </div>

          {queued.length > 1 && (
            <div>
              <p className="mb-1 text-sm font-medium">Queue order</p>
              <ul className="divide-y divide-line rounded-md border border-line text-sm">
                {queued.map((r, i) => (
                  <li key={r.orgId} className="flex items-center gap-2 px-3 py-1">
                    <span className="tnum w-6 text-muted">{r.rank}</span>
                    <span className="min-w-0 flex-1 truncate">{nameOf(r.orgId)}</span>
                    <Button
                      variant="ghost"
                      className="w-12 px-0"
                      aria-label={`Move ${nameOf(r.orgId)} up`}
                      disabled={i === 0}
                      onClick={() => done(moveQueued(c.id, r.orgId, -1), "Moved up.")}
                    >
                      <Icon as={ArrowUp} />
                    </Button>
                    <Button
                      variant="ghost"
                      className="w-12 px-0"
                      aria-label={`Move ${nameOf(r.orgId)} down`}
                      disabled={i === queued.length - 1}
                      onClick={() => done(moveQueued(c.id, r.orgId, 1), "Moved down.")}
                    >
                      <Icon as={ArrowDown} />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

// Live view of the automatic dispatch for one case: weights, ranking, per-organization status.
export default function DispatchPanel({ c, orgs, onShowHospitals }: { c: Case; orgs: Org[]; onShowHospitals: () => void }) {
  const dp = c.dispatch;
  const nameOf = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;
  const kindOf = (id: string) => {
    const o = orgs.find((x) => x.id === id);
    return o ? ORG_KIND_LABEL[o.type] : "";
  };

  if (!dp) {
    return (
      <Card>
        <SectionTitle className="mb-2">Dispatch</SectionTitle>
        <p className="text-sm text-muted">Dispatch starts once the case is verified.</p>
      </Card>
    );
  }

  const filteredByOrg = new Map<string, string[]>();
  for (const f of dp.filtered) {
    const list = filteredByOrg.get(f.orgId) ?? [];
    const line = `${f.reason}`;
    if (!list.includes(line)) list.push(line);
    filteredByOrg.set(f.orgId, list);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <SectionTitle>Dispatch</SectionTitle>
          {dp.paused && <Badge tone="high">Paused</Badge>}
          <span className="tnum ml-auto text-xs text-muted">
            Round {dp.round}, radius {dp.radiusKm} km
          </span>
        </div>

        {dp.phase === "ranking" && (
          <p className="animate-pulse-soft mt-3 text-sm" role="status">
            AI analyzing...
          </p>
        )}

        {dp.weights && (
          <div className="mt-3">
            <ul className="flex flex-col gap-1.5">
              {FACTOR_KEYS.map((k) => (
                <li key={k} className="grid grid-cols-[110px_minmax(0,1fr)_32px] items-center gap-2 text-xs">
                  <span className="text-muted">{FACTOR_LABEL[k]}</span>
                  <span className="h-2 rounded-full border border-line-strong">
                    <span className="block h-full rounded-full bg-fg" style={{ width: `${Math.min(100, dp.weights![k])}%` }} />
                  </span>
                  <span className="tnum text-right">{dp.weights![k]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">
              {dp.profile && dp.profile in PROFILE_LABEL ? `Profile: ${PROFILE_LABEL[dp.profile as ProfileName]}. ` : ""}{dp.weightsSource === "ai" ? "Profile suggested by AI." : "Default profile for this case."}
            </p>
          </div>
        )}

        {dp.rationale && <p className="mt-3 text-sm">{dp.rationale}</p>}
      </Card>

      {dp.phase === "exhausted" && (
        <div role="alert" className="rounded-md border border-line-strong bg-raised p-4">
          <p className="text-sm font-medium">No organization is available</p>
          <p className="mt-1 text-sm">{dp.exhaustedReason ?? "No organization accepted."}</p>
          {filteredByOrg.size > 0 && (
            <ul className="mt-3 space-y-1 text-xs text-muted">
              {[...filteredByOrg.entries()].map(([id, reasons]) => (
                <li key={id}>
                  <span className="text-fg">{nameOf(id)}</span>: {reasons.join(", ")}
                </li>
              ))}
            </ul>
          )}
          <Button className="mt-3" variant="primary" onClick={onShowHospitals}>
            Open nearby hospitals
          </Button>
        </div>
      )}

      {dp.ranked.length > 0 && (
        <Card className="p-0">
          <ol className="divide-y divide-line">
            {dp.ranked.map((r) => {
              const state = orgDispatchState(c, r.orgId);
              return (
                <li key={r.orgId} className="flex gap-3 px-4 py-3">
                  <span className="tnum w-5 shrink-0 text-sm text-muted">{r.rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-medium">{nameOf(r.orgId)}</span>
                      <Badge dot={false}>{kindOf(r.orgId)}</Badge>
                      <Badge tone={STATE_TONE[state]}>{state}</Badge>
                    </p>
                    <p className="tnum text-xs text-muted">
                      {r.km} km · score {r.score}
                    </p>
                    {r.why && <p className="mt-0.5 text-xs">{r.why}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}
    </div>
  );
}
