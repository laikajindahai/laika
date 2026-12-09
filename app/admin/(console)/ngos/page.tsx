"use client";

import { useState } from "react";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ngoStats } from "@/lib/ngoStats";
import { setOrgVerified, useStore } from "@/lib/store";
import { ORG_KIND_LABEL, ORG_KINDS, type OrgKind } from "@/lib/types";
import Switch from "@/components/Switch";

// Organization registrations: hospitals, veterinarians and NGOs. New organizations stay "Pending
// verification" and receive no offers until an admin approves them with the Verify toggle.
export default function AdminOrganizationsPage() {
  const data = useStore();
  const [kind, setKind] = useState<OrgKind | "all">("all");
  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;

  const orgs = [...data.orgs]
    .filter((o) => kind === "all" || o.type === kind)
    .sort((a, b) => Number(a.verified) - Number(b.verified) || a.name.localeCompare(b.name));

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Organizations</h1>
        <select
          aria-label="Type"
          value={kind}
          onChange={(e) => setKind(e.target.value as OrgKind | "all")}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All types</option>
          {ORG_KINDS.map((k) => (
            <option key={k} value={k}>
              {ORG_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      <p className="mb-6 text-sm text-stone-500">
        Verification approves an organization for offers. Pending organizations are not offered any cases.
      </p>

      <ul className="flex flex-col gap-3">
        {orgs.map((o) => {
          const s = ngoStats(data, o.id);
          const vols = data.volunteers.filter((v) => v.orgId === o.id && v.approval !== "pending");
          const waiting = data.volunteers.filter((v) => v.orgId === o.id && v.approval === "pending").length;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-extrabold">
                  {o.name}
                  <span className="rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-bold text-white">{ORG_KIND_LABEL[o.type]}</span>
                  {o.demoAccess && (
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900">{DEMO_ACCESS_LABEL}</span>
                  )}
                </p>
                <p className="text-sm text-stone-600">
                  {o.serviceArea} · Reg. {o.registrationNumber}
                </p>
                <p className="text-sm text-stone-600">
                  {o.contactPerson} · {o.phone} · {o.email}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {vols.length} volunteers ({vols.filter((v) => v.onShift).length} on shift
                  {waiting > 0 ? `, ${waiting} waiting for approval` : ""}) · {o.kennels.total - o.kennels.used}/{o.kennels.total}{" "}
                  {o.type === "ngo" ? "foster places" : "kennels"} free · {s.received} offers, {s.accepted} accepted, {s.rescued} rescued
                </p>
                <p className={`mt-1 text-sm font-bold ${o.verified ? "text-emerald-800" : "text-amber-800"}`}>
                  {o.verified ? "Verified" : "Pending verification"}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm font-bold">
                Verify
                <Switch on={o.verified} label={`Verify ${o.name}`} onToggle={() => setOrgVerified(o.id, !o.verified)} />
              </label>
            </li>
          );
        })}
        {orgs.length === 0 && <li className="p-8 text-center text-stone-500">No organizations match.</li>}
      </ul>
    </main>
  );
}
