"use client";

import Link from "next/link";
import { applyAction, updateCase } from "@/lib/store";
import { SPECIES_EMOJI } from "@/lib/triage";
import { isOpen, type Case } from "@/lib/types";
import UrgencyChip from "@/components/UrgencyChip";
import { effectiveLabel, isQueueVisible } from "@/lib/verify";
import { VerificationBadge } from "./badges";

const UNACCEPTED = new Set<Case["status"]>(["received", "triaged", "dispatching", "reassigned"]);

// Up to 3 cards: unaccepted CRITICAL first, then low-confidence cases needing a human confirm,
// then whatever has waited longest. `ranked` is already urgency-then-wait ordered.
export function pickNextActions(all: Case[]): Case[] {
  // Suspicious and flagged cases never reach Next actions.
  const ranked = all.filter(isQueueVisible);
  const byWait = (a: Case, b: Case) => a.createdAt.localeCompare(b.createdAt);
  const critical = ranked.filter((c) => c.urgency === "CRITICAL" && UNACCEPTED.has(c.status)).sort(byWait);
  const confirm = ranked.filter((c) => c.needsHumanConfirm && isOpen(c.status)).sort(byWait);
  const waiting = ranked.filter((c) => UNACCEPTED.has(c.status)).sort(byWait);

  const picked: Case[] = [];
  for (const c of [...critical, ...confirm, ...waiting]) {
    if (picked.length === 3) break;
    if (!picked.some((p) => p.id === c.id)) picked.push(c);
  }
  return picked;
}

function oneLine(summary: string): string {
  const first = summary.split(/(?<=\.)\s/)[0] ?? summary;
  return first.length > 90 ? `${first.slice(0, 87)}…` : first;
}

export default function NextActions({ cases }: { cases: Case[] }) {
  if (cases.length === 0) {
    return <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-stone-500">Nothing needs you right now.</p>;
  }
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cases.map((c) => {
        const confirm = c.needsHumanConfirm;
        return (
          <div key={c.id} className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                {c.photoThumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photoThumb} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-2xl">
                    {SPECIES_EMOJI[c.species]}
                  </span>
                )}
              </div>
              <UrgencyChip urgency={c.urgency} />
              <VerificationBadge label={effectiveLabel(c)} />
            </div>
            <Link href={`/org/case/${c.id}`} className="flex-1 text-sm leading-snug hover:underline">
              {oneLine(c.summary)}
              {c.reportIds.length > 1 && (
                <span className="block pt-1 text-xs text-stone-500">Merged: {c.reportIds.length} reports</span>
              )}
            </Link>
            <button
              onClick={() =>
                confirm
                  ? updateCase(c.id, { needsHumanConfirm: false }, { text: "Triage confirmed by a coordinator", internal: true })
                  : applyAction(c.id, "accept")
              }
              className="rounded-lg bg-stone-950 py-2.5 font-bold text-white"
            >
              {confirm ? "Confirm" : "Accept"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
