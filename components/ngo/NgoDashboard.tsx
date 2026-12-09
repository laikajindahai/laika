"use client";

import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ORG_KIND_LABEL } from "@/lib/types";
import { useMemo } from "react";
import Link from "next/link";
import { ngoStats } from "@/lib/ngoStats";
import { useNgo } from "@/lib/useNgo";
import ActiveCaseCard from "./ActiveCaseCard";
import OfferCard from "./OfferCard";


export default function NgoDashboard() {
  const { data, org } = useNgo();

  const view = useMemo(() => {
    if (!data || !org) return null;
    // Only what is addressed to this NGO: pending offers, and cases it accepted.
    const offers = data.cases
      .filter((c) => c.status === "offered" && c.offers.some((o) => o.orgId === org.id && o.state === "pending"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const active = data.cases
      .filter((c) => c.acceptedByOrgId === org.id && c.status !== "closed")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const vols = data.volunteers.filter((v) => v.orgId === org.id && v.approval !== "pending");
    return { offers, active, vols, stats: ngoStats(data, org.id) };
  }, [data, org]);

  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;
  if (!org || !view) {
    return (
      <p className="p-8 text-stone-600">
        Could not find your organization.{" "}
        <Link href="/ngo/login" className="underline">
          Log in again
        </Link>
      </p>
    );
  }

  const free = org.kennels.total - org.kennels.used;
  const onShift = view.vols.filter((v) => v.onShift).length;
  const strip = [
    { label: "Offers waiting", value: String(view.offers.length), warn: view.offers.length > 0 },
    { label: "Active cases", value: String(view.active.filter((c) => c.status !== "rescued").length) },
    { label: "Volunteers on shift", value: `${onShift} / ${view.vols.length}` },
    { label: org.type === "ngo" ? "Foster capacity free" : "Kennels free", value: `${free} / ${org.kennels.total}` },
  ];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-8">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-extrabold">{org.name}</h1>
        <span className="rounded-full bg-stone-900 px-2.5 py-1 text-xs font-bold text-white">{ORG_KIND_LABEL[org.type]}</span>
        {org.demoAccess && (
          <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-900">{DEMO_ACCESS_LABEL}</span>
        )}
      </div>
      {!org.verified && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <b>Pending verification.</b> The platform admin has not approved your organization yet, so no cases are
          offered to you. You can still set up your profile and volunteers.
        </p>
      )}

      <div className="grid grid-cols-2 divide-stone-200 rounded-xl border border-stone-200 bg-white sm:grid-cols-4 sm:divide-x">
        {strip.map((i) => (
          <div key={i.label} className="px-4 py-3">
            <p className={`text-xl font-extrabold ${i.warn ? "text-amber-700" : ""}`}>{i.value}</p>
            <p className="text-xs text-stone-500">{i.label}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Incoming offers</h2>
        {view.offers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            No offers right now. New cases near you appear here with a countdown.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {view.offers.map((c) => (
              <OfferCard key={c.id} c={c} org={org} orgs={data.orgs} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Your active cases</h2>
        {view.active.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
            You have no active cases.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {view.active.map((c) => (
              <ActiveCaseCard key={c.id} c={c} org={org} volunteers={view.vols} cases={data.cases} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Your numbers</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Offers received", view.stats.received],
            ["Accepted", view.stats.accepted],
            ["Rejected or passed", view.stats.rejected],
            ["Not answered in time", view.stats.expired],
            ["Average reply", view.stats.avgResponseMin === null ? "–" : `${view.stats.avgResponseMin} min`],
            ["Rescued", view.stats.rescued],
            ["Still open", view.stats.active],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl border border-stone-200 bg-white px-4 py-3">
              <p className="text-xl font-extrabold">{value}</p>
              <p className="text-xs text-stone-500">{label}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
