"use client";

import Link from "next/link";
import { avgResponseMin } from "@/components/admin/queues";
import { ngoStats } from "@/lib/ngoStats";
import { useStore } from "@/lib/store";
import { STATUS_LABEL, type CaseStatus, type Urgency } from "@/lib/types";
import EmptyState from "@/components/ui/EmptyState";
import Skeleton from "@/components/ui/Skeleton";
import { SectionTitle } from "@/components/ui/Card";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/Table";

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];

// Platform analytics, worked out from the cases and offers in this browser. Plain numbers, no charts.
export default function AdminAnalyticsPage() {
  const data = useStore();
  if (!data) {
    return (
      <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 md:px-6">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const byStatus = new Map<CaseStatus, number>();
  for (const c of data.cases) byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);

  const decided = data.cases.filter((c) => c.status !== "flagged_fake");
  const accepted = decided.filter((c) => c.acceptedByOrgId).length;
  const offersSent = data.cases.reduce((n, c) => n + c.offers.length, 0);
  const rescued = data.cases.filter((c) => c.status === "rescued" || c.status === "closed").length;
  const avg = avgResponseMin(data.cases);

  const cards: [string, string | number][] = [
    ["Cases", data.cases.length],
    ["Offers sent", offersSent],
    ["Accepted by an organization", `${accepted} (${decided.length ? Math.round((accepted / decided.length) * 100) : 0}%)`],
    ["Average time to accept", avg === null ? "–" : `${avg} min`],
    ["Unaccepted now", byStatus.get("unaccepted") ?? 0],
    ["Rescued or closed", rescued],
    ["Flagged as fake", byStatus.get("flagged_fake") ?? 0],
    ["Volunteers on shift", `${data.volunteers.filter((v) => v.onShift).length} / ${data.volunteers.length}`],
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl">Analytics</h1>
        <Link href="/admin" className="inline-flex min-h-12 items-center text-sm text-muted hover:text-fg">
          Back to overview
        </Link>
      </div>

      {data.cases.length === 0 && <EmptyState title="No cases yet. These numbers fill in as reports come in." />}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-md border border-line bg-surface px-4 py-3">
            <dd className="tnum text-xl">{value}</dd>
            <dt className="text-xs text-muted">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <SectionTitle className="mb-2">Cases by status</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface text-sm">
            {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
              <li key={s} className="flex justify-between px-4 py-2">
                <span>{STATUS_LABEL[s]}</span>
                <span className="tnum">{byStatus.get(s) ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <SectionTitle className="mb-2">Cases by urgency</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface text-sm">
            {URGENCIES.map((u) => (
              <li key={u} className="flex justify-between px-4 py-2">
                <span>{u}</span>
                <span className="tnum">{data.cases.filter((c) => c.urgency === u).length}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <SectionTitle className="mb-2">Organization response</SectionTitle>
        {data.orgs.length === 0 ? (
          <EmptyState title="No organizations yet." />
        ) : (
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Organization</Th>
                  <Th>Offers</Th>
                  <Th>Accepted</Th>
                  <Th>Rejected</Th>
                  <Th>No answer</Th>
                  <Th>Avg reply</Th>
                  <Th>Rescued</Th>
                </tr>
              </thead>
              <tbody>
                {data.orgs.map((o) => {
                  const s = ngoStats(data, o.id);
                  return (
                    <Tr key={o.id}>
                      <Td>
                        {o.name}
                        {!o.verified && <span className="ml-2 text-xs text-muted">(pending)</span>}
                      </Td>
                      <Td>{s.received}</Td>
                      <Td>{s.accepted}</Td>
                      <Td>{s.rejected}</Td>
                      <Td>{s.expired}</Td>
                      <Td>{s.avgResponseMin === null ? "–" : `${s.avgResponseMin} min`}</Td>
                      <Td>{s.rescued}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </section>
    </div>
  );
}
