"use client";

import Link from "next/link";
import { useMyReports } from "@/lib/myReports";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { SPECIES_EMOJI } from "@/lib/triage";
import { STATUS_LABEL } from "@/lib/types";
import UrgencyChip from "@/components/UrgencyChip";

function ago(iso: string, now: number | null): string {
  if (now === null) return "";
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
}

export default function MyReports() {
  const ids = useMyReports();
  const data = useStore();
  const now = useNow(30_000);

  const items = [...ids]
    .reverse()
    .map((rid) => {
      const report = data?.reports.find((r) => r.id === rid);
      const c = data?.cases.find((x) => x.reportIds.includes(rid));
      return report && c ? { report, c } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <section className="mt-2">
      <h2 className="mb-2 text-lg font-extrabold">My reports</h2>
      {items.length === 0 ? (
        <p className="text-sm text-stone-600">Reports you make on this device show up here.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map(({ report, c }) => (
            <li key={report.id}>
              <Link
                href={`/track/${c.id}`}
                className="flex items-center gap-3 rounded-2xl border-2 border-stone-300 bg-white p-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                  {report.photoThumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={report.photoThumb} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-3xl">{SPECIES_EMOJI[c.species]}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{c.label}</p>
                  <p className="text-sm text-stone-700">{STATUS_LABEL[c.status]}</p>
                  <p className="text-xs text-stone-500">{ago(report.createdAt, now)}</p>
                </div>
                <UrgencyChip urgency={c.urgency} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
