"use client";

import { resetListings } from "@/lib/hospitals";
import { useMemo, useState } from "react";
import Link from "next/link";
import { buildPlan } from "@/lib/allocator";
import { manualRoute, widenRadius } from "@/lib/offers";
import {
  confirmTriage,
  dismissDuplicate,
  mergeCaseInto,
  clearAllCases,
  resetDemo,
  simulateSurge,
  useStore,
} from "@/lib/store";
import { SPECIES_EMOJI } from "@/lib/triage";
import { formatWait, useNow } from "@/lib/useNow";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { volunteerView } from "@/lib/volunteers";
import { effectiveLabel } from "@/lib/verify";
import { isOpen, STATUS_LABEL, type Case, type CaseStatus, type Org, type Urgency } from "@/lib/types";
import ActiveRescues from "./ActiveRescues";
import AllocationPlan from "./AllocationPlan";
import ResourceStrip from "./ResourceStrip";
import VerifyButtons from "./VerifyButtons";
import { VerificationBadge } from "@/components/badges";
import DemoBadge from "@/components/DemoBadge";
import StatusChip from "@/components/StatusChip";
import UrgencyChip from "@/components/UrgencyChip";

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];
const SELECT = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm";

function offerSummary(c: Case, orgs: Org[]): string {
  const name = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;
  return c.offers.length === 0
    ? "No offers were sent."
    : c.offers.map((o) => `${name(o.orgId)}: ${o.state}${o.reason ? ` (${o.reason})` : ""}`).join(" · ");
}

function UnacceptedCard({ c, orgs }: { c: Case; orgs: Org[] }) {
  const [org, setOrg] = useState("");
  const [err, setErr] = useState("");
  const candidates = orgs.filter((o) => o.verified);
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <UrgencyChip urgency={c.urgency} />
        <Link href={`/admin/case/${c.id}`} className="min-w-0 flex-1 font-semibold hover:underline">
          {SPECIES_EMOJI[c.species]} {c.label} · {c.landmark}
        </Link>
      </div>
      <p className="mt-1 text-sm text-stone-600">{offerSummary(c, orgs)}</p>
      <p className="mt-0.5 flex items-center gap-2"><ReportedAt at={c.createdAt} /><NewBadge at={c.createdAt} /></p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            const r = widenRadius(c.id);
            setErr(r.ok ? "" : r.error);
          }}
          className="rounded-lg border border-stone-500 bg-white px-3 py-1.5 text-xs font-bold hover:bg-stone-100"
        >
          Widen radius
        </button>
        <select aria-label="Route to organization" value={org} onChange={(e) => setOrg(e.target.value)} className={SELECT}>
          <option value="">Route to an organization…</option>
          {candidates.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <button
          disabled={!org}
          onClick={() => {
            const r = manualRoute(c.id, org);
            setErr(r.ok ? "" : r.error);
          }}
          className="rounded-lg bg-stone-950 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
        >
          Route
        </button>
      </div>
      {err && <p className="mt-1 text-xs font-semibold text-red-700">{err}</p>}
    </li>
  );
}

export default function AdminDashboard() {
  const data = useStore();
  const now = useNow(1000);
  const planNow = useNow(5000);
  const [fStatus, setFStatus] = useState<CaseStatus | "all">("all");
  const [fUrgency, setFUrgency] = useState<Urgency | "all">("all");
  const [note, setNote] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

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

  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;

  const orgName = (id?: string) => data.orgs.find((o) => o.id === id)?.name ?? "–";
  const sorted = [...data.cases].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unaccepted = sorted.filter((c) => c.status === "unaccepted");
  const review = sorted.filter((c) => c.status === "under_review" && !c.possibleDuplicateOf);
  const confirm = sorted.filter((c) => c.needsHumanConfirm && isOpen(c.status) && c.status !== "under_review");
  const duplicates = sorted.filter((c) => c.possibleDuplicateOf && isOpen(c.status));
  const flagged = sorted.filter((c) => c.status === "flagged_fake");
  const offered = sorted.filter((c) => c.status === "offered").length;
  const active = data.cases.filter((c) => isOpen(c.status)).length;
  const shown = sorted.filter((c) => (fStatus === "all" || c.status === fStatus) && (fUrgency === "all" || c.urgency === fUrgency));
  const box = "divide-y divide-stone-200 overflow-hidden rounded-xl border bg-white";

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8">
      <ResourceStrip activeCases={active} plan={plan} waitingForNgo={offered} unaccepted={unaccepted.length} />

      <ActiveRescues cases={data.cases} now={now} />

      <section>
        <h2 className="mb-1 text-lg font-extrabold">Unaccepted{unaccepted.length ? ` (${unaccepted.length})` : ""}</h2>
        <p className="mb-3 text-sm text-stone-500">Rejected by every organization in range. Widen the radius or route a case by hand.</p>
        {unaccepted.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            Every case has an organization.
          </p>
        ) : (
          <ul className={`${box} border-red-300`}>
            {unaccepted.map((c) => (
              <UnacceptedCard key={c.id} c={c} orgs={data.orgs} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-extrabold">Needs review{review.length + confirm.length ? ` (${review.length + confirm.length})` : ""}</h2>
        <p className="mb-3 text-sm text-stone-500">
          Suspicious reports wait here until you decide. Low-confidence triage needs a person to confirm it.
        </p>
        {review.length + confirm.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">Nothing to review.</p>
        ) : (
          <ul className={`${box} border-amber-300`}>
            {review.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <UrgencyChip urgency={c.urgency} />
                <Link href={`/admin/case/${c.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="font-semibold">{c.label}</span>
                  <span className="text-sm text-stone-600"> · {c.landmark}</span>
                  <span className="ml-2"><NewBadge at={c.createdAt} /></span>
                  <ReportedAt at={c.createdAt} className="block text-xs text-stone-500" />
                </Link>
                <VerificationBadge label={effectiveLabel(c)} />
                <VerifyButtons c={c} />
              </li>
            ))}
            {confirm.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <UrgencyChip urgency={c.urgency} />
                <Link href={`/admin/case/${c.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="font-semibold">{c.label}</span>
                  <span className="text-sm text-stone-600">
                    {" "}
                    · confidence {Math.round(c.confidence * 100)}%, below 75%
                  </span>
                  <ReportedAt at={c.createdAt} className="block text-xs text-stone-500" />
                </Link>
                <button
                  onClick={() => confirmTriage(c.id)}
                  className="rounded-md bg-stone-950 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Confirm triage
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {duplicates.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-extrabold">Duplicate review ({duplicates.length})</h2>
          <p className="mb-3 text-sm text-stone-500">Reports within 20 m of an open case whose photo could not be compared.</p>
          <ul className={`${box} border-sky-300`}>
            {duplicates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={`/admin/case/${c.id}`} className="min-w-0 flex-1 hover:underline">
                  <span className="font-semibold">
                    {c.label} · {c.landmark}
                  </span>
                  <span className="text-sm text-stone-600">
                    {" "}
                    · possible duplicate of #{c.possibleDuplicateOf!.caseId} ({c.possibleDuplicateOf!.distanceM.toFixed(1)} m)
                  </span>
                </Link>
                <button
                  onClick={() => mergeCaseInto(c.id, c.possibleDuplicateOf!.caseId)}
                  className="rounded-md bg-stone-950 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Confirm merge
                </button>
                <button
                  onClick={() => dismissDuplicate(c.id)}
                  className="rounded-md border border-stone-500 bg-white px-3 py-1.5 text-xs font-bold"
                >
                  Not a duplicate
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AllocationPlan plan={plan} orgNames={Object.fromEntries(data.orgs.map((o) => [o.id, o.name]))} />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">All cases</h2>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Urgency" className={SELECT} value={fUrgency} onChange={(e) => setFUrgency(e.target.value as Urgency | "all")}>
              <option value="all">Urgency: all</option>
              {URGENCIES.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
            <select aria-label="Status" className={SELECT} value={fStatus} onChange={(e) => setFStatus(e.target.value as CaseStatus | "all")}>
              <option value="all">Status: all</option>
              {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white">
          {shown.map((c) => (
            <li key={c.id}>
              <Link
                href={`/admin/case/${c.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 hover:bg-stone-50 md:grid-cols-[90px_1.2fr_1.4fr_1fr_80px_140px]"
              >
                <UrgencyChip urgency={c.urgency} />
                <span className="font-semibold">
                  {c.label}
                  {c.reportIds.length > 1 && (
                    <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-[11px] font-bold">×{c.reportIds.length}</span>
                  )}
                  <span className="ml-2"><NewBadge at={c.createdAt} /></span>
                  <ReportedAt at={c.createdAt} className="block text-xs font-normal text-stone-500" />
                </span>
                <span className="hidden truncate text-sm text-stone-600 md:block">{c.landmark}</span>
                <span className="hidden truncate text-sm text-stone-600 md:block">{orgName(c.acceptedByOrgId)}</span>
                <span className="hidden font-mono text-sm text-stone-700 md:block">{formatWait(c.createdAt, now)}</span>
                <StatusChip status={c.status} />
              </Link>
            </li>
          ))}
          {shown.length === 0 && <li className="p-8 text-center text-stone-500">No cases match.</li>}
        </ul>
        {flagged.length > 0 && fStatus === "all" && (
          <p className="mt-2 text-xs text-stone-500">{flagged.length} flagged as fake. Filter by status to see them.</p>
        )}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-lg font-extrabold">Demo tools</h2>
          <DemoBadge note="Admin only" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setNote(`Added ${simulateSurge()} reports at once. Organizations are being offered them now.`)}
            className="rounded-lg border border-stone-400 bg-white px-4 py-2 text-sm font-bold hover:bg-stone-100"
          >
            Simulate surge
          </button>
          <button
            onClick={() => {
              if (window.confirm("Reset to the starting data: the imported hospital listings and the one demo organization? Cases and volunteers are removed.")) {
                resetDemo();
                void resetListings().then((r) => setNote(`Demo data loaded: ${r.imported} listings, 1 demo organization, no volunteers, no cases.`));
              }
            }}
            className="rounded-lg border border-red-700 bg-white px-4 py-2 text-sm font-bold text-red-800 hover:bg-red-50"
          >
            Load demo data
          </button>
          {!confirmClear ? (
            <button
              onClick={() => setConfirmClear(true)}
              className="rounded-lg border border-red-700 bg-white px-4 py-2 text-sm font-bold text-red-800 hover:bg-red-50"
            >
              Clear all cases
            </button>
          ) : (
            <span role="alertdialog" aria-label="Confirm clear all cases" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2">
              <span className="text-sm font-semibold text-red-900">
                Delete every case, timeline, offer, notification and citizen message? Organizations, volunteers, listings and settings stay.
              </span>
              <button
                onClick={() => {
                  clearAllCases();
                  setConfirmClear(false);
                  setNote("All cases cleared.");
                }}
                className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-bold text-white"
              >
                Yes, clear all
              </button>
              <button
                onClick={() => setConfirmClear(false)}
                className="rounded-md border border-stone-400 bg-white px-3 py-1.5 text-sm font-bold"
              >
                Cancel
              </button>
            </span>
          )}
          {note && <p className="text-sm text-stone-700">{note}</p>}
        </div>
      </section>
    </main>
  );
}

