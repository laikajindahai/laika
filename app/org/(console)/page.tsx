"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, rankCases } from "@/lib/store";
import { useNow, formatWait } from "@/lib/useNow";
import { SERVICE_LABEL } from "@/lib/contacts";
import { SPECIES_LABEL } from "@/lib/triage";
import { effectiveLabel, isAwaitingReview, isFlagged, isQueueVisible } from "@/lib/verify";
import { isOpen, STATUS_LABEL, type CaseStatus, type ServiceType, type Urgency } from "@/lib/types";
import ResourceStrip from "@/components/org/ResourceStrip";
import AllocationPlan from "@/components/org/AllocationPlan";
import { buildPlan } from "@/lib/allocator";
import { kennels } from "@/lib/capacity";
import { allVolunteers, useRegisteredVolunteers } from "@/lib/volunteers";
import NextActions, { pickNextActions } from "@/components/org/NextActions";
import ActiveRescues from "@/components/org/ActiveRescues";
import WebSignals from "@/components/org/WebSignals";
import VerifyButtons from "@/components/org/VerifyButtons";
import { VerificationBadge } from "@/components/org/badges";

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];
const DOT: Record<Urgency, string> = {
  CRITICAL: "bg-red-600",
  HIGH: "bg-orange-500",
  WATCH: "bg-sky-600",
  LOW: "bg-stone-400",
};
const SELECT = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm";

export default function OrgPage() {
  const data = useStore();
  const now = useNow(1000);
  const [urgency, setUrgency] = useState<Urgency | "all">("all");
  const [status, setStatus] = useState<CaseStatus | "all" | "flagged">("all");
  const [service, setService] = useState<ServiceType | "all">("all");

  const ranked = useMemo(() => (data ? rankCases(data.cases) : []), [data]);
  const next = useMemo(() => pickNextActions(ranked), [ranked]);

  // Resource-aware allocation: recomputed every few seconds as waits and ETAs change.
  const planNow = useNow(5000);
  const registered = useRegisteredVolunteers();
  const plan = useMemo(() => {
    if (!data || planNow === null) return null;
    return buildPlan({
      cases: data.cases.filter((c) => !isFlagged(c)),
      rescuers: allVolunteers(registered),
      kennelsFree: kennels.reduce((n, k) => n + (k.total - k.used), 0),
      now: planNow,
    });
  }, [data, registered, planNow]);

  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;

  const review = ranked.filter(isAwaitingReview);
  // Flagged-fake cases are hidden from the queue and only appear under the Flagged filter.
  const pool = status === "flagged" ? ranked.filter(isFlagged) : ranked.filter(isQueueVisible);
  const shown = pool.filter(
    (c) =>
      (urgency === "all" || c.urgency === urgency) &&
      (status === "all" || status === "flagged" || c.status === status) &&
      (service === "all" || c.serviceType === service),
  );
  const active = data.cases.filter((c) => isOpen(c.status) && !isFlagged(c)).length;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-8">
      <ResourceStrip activeCases={active} plan={plan} />

      <ActiveRescues cases={data.cases.filter((c) => !isFlagged(c))} now={now} />

      <AllocationPlan plan={plan} />

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Next actions</h2>
        <NextActions cases={next} />
      </section>

      {review.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-extrabold">Needs review</h2>
          <p className="mb-3 text-sm text-stone-500">Suspicious reports wait here until a person decides.</p>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-amber-300 bg-white">
            {review.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className={`h-3 w-3 rounded-full ${DOT[c.urgency]}`} aria-label={c.urgency} />
                <Link href={`/org/case/${c.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="font-semibold">{SPECIES_LABEL[c.species]}</span>
                  <span className="text-sm text-stone-600"> · {c.landmark}</span>
                </Link>
                <VerificationBadge label={effectiveLabel(c)} />
                <VerifyButtons c={c} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <WebSignals />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{status === "flagged" ? "Flagged as fake" : "Queue"}</h2>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Urgency" className={SELECT} value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency | "all")}>
              <option value="all">Urgency: all</option>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <select
              aria-label="Status"
              className={SELECT}
              value={status}
              onChange={(e) => setStatus(e.target.value as CaseStatus | "all" | "flagged")}
            >
              <option value="all">Status: all</option>
              {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
              <option value="flagged">Flagged as fake</option>
            </select>
            <select aria-label="Service type" className={SELECT} value={service} onChange={(e) => setService(e.target.value as ServiceType | "all")}>
              <option value="all">Service: all</option>
              {(Object.keys(SERVICE_LABEL) as ServiceType[]).map((s) => (
                <option key={s} value={s}>
                  {SERVICE_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {shown.map((c) => (
            <li key={c.id}>
              <Link
                href={`/org/case/${c.id}`}
                className="grid grid-cols-[12px_1fr_auto] items-center gap-4 px-4 py-3 hover:bg-stone-50 md:grid-cols-[12px_120px_1fr_70px_130px]"
              >
                <span
                  className={`h-3 w-3 rounded-full ${DOT[c.urgency]}`}
                  title={c.urgency}
                  aria-label={c.urgency}
                />
                <span className="font-semibold md:col-auto">
                  {SPECIES_LABEL[c.species]}
                  {c.webSignal && (
                    <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-900">Web</span>
                  )}
                  {c.reportIds.length > 1 && (
                    <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-[11px] font-bold">
                      ×{c.reportIds.length}
                    </span>
                  )}
                </span>
                <span className="hidden truncate text-sm text-stone-600 md:block">{c.landmark}</span>
                <span className="font-mono text-sm text-stone-700">{formatWait(c.createdAt, now)}</span>
                <span className="hidden text-sm text-stone-600 md:block">{STATUS_LABEL[c.status]}</span>
              </Link>
            </li>
          ))}
          {shown.length === 0 && <li className="p-8 text-center text-stone-500">No cases match.</li>}
        </ul>
      </section>
    </main>
  );
}
