"use client";

import Link from "next/link";
import { useMyReports } from "@/lib/myReports";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { PawPrint } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import { SectionTitle } from "@/components/ui/Card";
import { citizenLabel } from "@/lib/types";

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
    <section>
      <SectionTitle className="mb-2">My reports</SectionTitle>
      {items.length === 0 ? (
        <EmptyState title="Reports you make on this device show up here." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map(({ report, c }) => (
            <li key={report.id}>
              <Link
                href={`/track/${c.id}`}
                className="flex min-h-16 items-center gap-3 rounded-md border border-line bg-surface p-3 transition-colors duration-150 hover:border-line-strong"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised text-muted">
                  {report.photoThumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={report.photoThumb} alt="" width={48} height={48} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <Icon as={PawPrint} size={20} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.label}</p>
                  <p className="text-sm text-muted">{citizenLabel(c.status)}</p>
                </div>
                <span className="tnum shrink-0 text-xs text-muted">{ago(report.createdAt, now)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
