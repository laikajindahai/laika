"use client";

import { ngoStats } from "@/lib/ngoStats";
import { useStore } from "@/lib/store";
import { STATUS_LABEL, type CaseStatus, type Urgency } from "@/lib/types";

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

// Platform analytics, worked out from the cases and offers in this browser.
export default function AdminAnalyticsPage() {
  const data = useStore();
  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;

  const byStatus = new Map<CaseStatus, number>();
  for (const c of data.cases) byStatus.set(c.status, (byStatus.get(c.status) ?? 0) + 1);

  // Minutes from the first offer to the accepted offer.
  const toAccept = data.cases.flatMap((c) => {
    const first = c.offers.map((o) => Date.parse(o.offeredAt)).sort((a, b) => a - b)[0];
    const acc = c.offers.find((o) => o.state === "accepted" && o.decidedAt);
    return first && acc ? [(Date.parse(acc.decidedAt!) - first) / 60_000] : [];
  });
  const decided = data.cases.filter((c) => c.status !== "flagged_fake");
  const accepted = decided.filter((c) => c.acceptedByOrgId).length;
  const offersSent = data.cases.reduce((n, c) => n + c.offers.length, 0);
  const rescued = data.cases.filter((c) => c.status === "rescued" || c.status === "closed").length;

  const cards = [
    ["Cases", data.cases.length],
    ["Offers sent", offersSent],
    ["Accepted by an organization", `${accepted} (${decided.length ? Math.round((accepted / decided.length) * 100) : 0}%)`],
    ["Average time to accept", mean(toAccept) === null ? "–" : `${mean(toAccept)} min`],
    ["Unaccepted now", byStatus.get("unaccepted") ?? 0],
    ["Rescued or closed", rescued],
    ["Flagged as fake", byStatus.get("flagged_fake") ?? 0],
    ["Volunteers on shift", `${data.volunteers.filter((v) => v.onShift).length} / ${data.volunteers.length}`],
  ];

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
      <h1 className="mb-6 text-2xl font-extrabold">Analytics</h1>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-stone-200 bg-white px-4 py-3">
            <p className="text-xl font-extrabold">{value}</p>
            <p className="text-xs text-stone-500">{label}</p>
          </div>
        ))}
      </div>

      <div className="mb-8 grid gap-6 md:grid-cols-2">
        <section>
          <h2 className="mb-2 text-lg font-extrabold">Cases by status</h2>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white text-sm">
            {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
              <li key={s} className="flex justify-between px-4 py-2">
                <span>{STATUS_LABEL[s]}</span>
                <b>{byStatus.get(s) ?? 0}</b>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="mb-2 text-lg font-extrabold">Cases by urgency</h2>
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white text-sm">
            {URGENCIES.map((u) => (
              <li key={u} className="flex justify-between px-4 py-2">
                <span>{u}</span>
                <b>{data.cases.filter((c) => c.urgency === u).length}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="mb-2 text-lg font-extrabold">Organization response</h2>
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-2">Organization</th>
                <th className="px-3 py-2">Offers</th>
                <th className="px-3 py-2">Accepted</th>
                <th className="px-3 py-2">Rejected</th>
                <th className="px-3 py-2">No answer</th>
                <th className="px-3 py-2">Avg reply</th>
                <th className="px-3 py-2">Rescued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.orgs.map((o) => {
                const s = ngoStats(data, o.id);
                return (
                  <tr key={o.id}>
                    <td className="px-4 py-2 font-semibold">
                      {o.name}
                      {!o.verified && <span className="ml-2 text-xs text-amber-700">(pending)</span>}
                    </td>
                    <td className="px-3 py-2">{s.received}</td>
                    <td className="px-3 py-2">{s.accepted}</td>
                    <td className="px-3 py-2">{s.rejected}</td>
                    <td className="px-3 py-2">{s.expired}</td>
                    <td className="px-3 py-2">{s.avgResponseMin === null ? "–" : `${s.avgResponseMin} min`}</td>
                    <td className="px-3 py-2">{s.rescued}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
