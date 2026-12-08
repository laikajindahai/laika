"use client";

import { SERVICE_LABEL } from "@/lib/contacts";
import { ngoStats } from "@/lib/ngoStats";
import { setOrgVerified, useStore } from "@/lib/store";
import Switch from "@/components/Switch";

// NGO registrations. New organizations stay "Pending verification" and receive no offers until an
// admin approves them with the Verify toggle.
export default function AdminNgosPage() {
  const data = useStore();
  if (!data) return <p className="p-8 text-stone-500">Loading…</p>;

  const orgs = [...data.orgs].sort((a, b) => Number(a.verified) - Number(b.verified) || a.name.localeCompare(b.name));

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">NGOs</h1>
      <p className="mb-6 text-sm text-stone-500">
        Verification approves an organization for offers. Pending organizations are not offered any cases.
      </p>

      <ul className="flex flex-col gap-3">
        {orgs.map((o) => {
          const s = ngoStats(data, o.id);
          const vols = data.volunteers.filter((v) => v.orgId === o.id);
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
              <div className="min-w-0">
                <p className="font-extrabold">{o.name}</p>
                <p className="text-sm text-stone-600">
                  {SERVICE_LABEL[o.type]} · {o.serviceArea} · Reg. {o.registrationNumber}
                </p>
                <p className="text-sm text-stone-600">
                  {o.contactPerson} · {o.phone} · {o.email}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {vols.length} volunteers ({vols.filter((v) => v.onShift).length} on shift) · {o.kennels.total - o.kennels.used}/
                  {o.kennels.total} kennels free · {s.received} offers, {s.accepted} accepted, {s.rescued} rescued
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
      </ul>
    </main>
  );
}
