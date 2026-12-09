"use client";

import { useMemo } from "react";
import { ngoStats } from "@/lib/ngoStats";
import { useNow } from "@/lib/useNow";
import ActiveCaseTable from "./ActiveCaseTable";
import NgoGate from "./NgoGate";
import OfferCard from "./OfferCard";
import { DashboardSkeleton } from "./skeletons";
import Card, { SectionTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import { Table, TableWrap, Td, Tr } from "@/components/ui/Table";
import Tabs from "@/components/ui/Tabs";
import { LinkButton } from "@/components/ui/Button";
import type { Case, Org, StoreData } from "@/lib/types";

const OFFER_PAGE = 50;

function Dashboard({ data, org }: { data: StoreData; org: Org }) {
  const now = useNow(30000);
  const view = useMemo(() => {
    // Only what is addressed to this NGO: pending offers, and cases it accepted. Newest first.
    const offers: Case[] = data.cases
      .filter((c) => c.status === "offered" && c.offers.some((o) => o.orgId === org.id && o.state === "pending"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // Offers lost to another organization stay visible for ten minutes, muted.
    const taken: Case[] = now === null ? [] : data.cases
      .filter((c) => c.acceptedByOrgId && c.acceptedByOrgId !== org.id && c.offers.some((o) => o.orgId === org.id && o.state === "cancelled" && !c.offers.some((p) => p.orgId === org.id && p.state === "pending") && now - Date.parse(o.decidedAt ?? c.updatedAt) < 10 * 60_000))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const active = data.cases
      .filter((c) => c.acceptedByOrgId === org.id && c.status !== "closed")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const vols = data.volunteers.filter((v) => v.orgId === org.id && v.approval !== "pending");
    return { offers, taken, active, vols, stats: ngoStats(data, org.id) };
  }, [data, org, now]);

  const free = org.kennels.total - org.kennels.used;
  const onShift = view.vols.filter((v) => v.onShift).length;
  const strip = [
    { label: "Offers waiting", value: String(view.offers.length) },
    { label: "Active cases", value: String(view.active.filter((c) => c.status !== "rescued").length) },
    { label: "Volunteers on shift", value: `${onShift} / ${view.vols.length}` },
    { label: org.type === "ngo" ? "Foster places free" : "Kennels free", value: `${free} / ${org.kennels.total}` },
  ];
  const numbers: [string, string | number][] = [
    ["Offers received", view.stats.received],
    ["Accepted", view.stats.accepted],
    ["Declined or passed", view.stats.rejected],
    ["Not answered in time", view.stats.expired],
    ["Average reply", view.stats.avgResponseMin === null ? "–" : `${view.stats.avgResponseMin} min`],
    ["Rescued", view.stats.rescued],
    ["Still open", view.stats.active],
  ];

  const tabs = [
    { id: "offers", label: "Offers", count: view.offers.length },
    { id: "active", label: "Active cases", count: view.active.length },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6">
      {!org.verified && (
        <p className="rounded-md border border-line-strong bg-surface p-4 text-sm">
          <span className="font-medium">Pending verification.</span>{" "}
          <span className="text-muted">
            The platform admin has not approved your organization yet, so no cases are offered to you. You can still set up your profile and volunteers.
          </span>
        </p>
      )}

      <dl className="grid grid-cols-2 divide-line rounded-md border border-line bg-surface sm:grid-cols-4 sm:divide-x">
        {strip.map((i) => (
          <div key={i.label} className="px-4 py-3">
            <dd className="tnum text-xl">{i.value}</dd>
            <dt className="text-xs text-muted">{i.label}</dt>
          </div>
        ))}
      </dl>

      <Tabs tabs={tabs}>
        {(active) =>
          active === "active" ? (
            view.active.length === 0 ? (
              <EmptyState title="You have no active cases." />
            ) : (
              <ActiveCaseTable rows={view.active} org={org} volunteers={view.vols} cases={data.cases} />
            )
          ) : view.offers.length === 0 && view.taken.length === 0 ? (
            <EmptyState
              title={org.onDuty === false ? "You are off duty. Offers will not arrive until you switch on duty." : "No offers right now. New cases near you appear here with a countdown."}
              action={view.active.length > 0 ? <LinkButton variant="secondary" href="/ngo?tab=active">See active cases</LinkButton> : undefined}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {view.offers.slice(0, OFFER_PAGE).map((c) => (
                <OfferCard key={c.id} c={c} org={org} orgs={data.orgs} />
              ))}
              {view.taken.map((c) => (
                <OfferCard key={`taken-${c.id}`} c={c} org={org} orgs={data.orgs} />
              ))}
            </div>
          )
        }
      </Tabs>

      <section>
        <SectionTitle className="mb-3">Your numbers</SectionTitle>
        <Card className="p-0">
          <TableWrap className="border-0">
            <Table>
              <tbody>
                {numbers.map(([label, value]) => (
                  <Tr key={label}>
                    <Td className="text-muted">{label}</Td>
                    <Td className="text-right">{value}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </Card>
      </section>
    </div>
  );
}

export default function NgoDashboard() {
  return <NgoGate fallback={<DashboardSkeleton />}>{({ data, org }) => <Dashboard data={data} org={org} />}</NgoGate>;
}
