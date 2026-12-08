"use client";

import { ORG_KINDS, setOrgVerified, useRegisteredOrgs } from "@/lib/orgAccounts";
import { useOrgSession } from "@/lib/orgSession";
import DemoBadge from "@/components/DemoBadge";

export default function SettingsPage() {
  const orgs = useRegisteredOrgs();
  const session = useOrgSession();
  const kind = (t: string) => ORG_KINDS.find((k) => k.value === t)?.label ?? t;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Settings</h1>
      <p className="mb-6 text-sm text-stone-500">
        Verification approves an organization for routing. Cases only go to verified organizations.
      </p>

      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-lg font-extrabold">Registered organizations</h2>
        <DemoBadge note="Demo approval toggle, stored in this browser" />
      </div>

      {orgs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No organizations have registered in this browser yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {orgs.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5">
              <div className="min-w-0">
                <p className="font-extrabold">
                  {o.name}
                  {session?.orgId === o.id && (
                    <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-[11px] font-bold">You</span>
                  )}
                </p>
                <p className="text-sm text-stone-600">
                  {kind(o.type)} · {o.serviceArea} · Reg. {o.registrationNumber}
                </p>
                <p className="text-sm text-stone-600">
                  {o.contactPerson} · {o.phone} · {o.email}
                </p>
                <p
                  className={`mt-1 text-sm font-bold ${o.verified ? "text-emerald-800" : "text-amber-800"}`}
                >
                  {o.verified ? "Verified" : "Pending verification"}
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
                Verify
                <button
                  role="switch"
                  aria-checked={o.verified}
                  aria-label={`Verify ${o.name}`}
                  onClick={() => setOrgVerified(o.id, !o.verified)}
                  className={`relative h-7 w-12 rounded-full transition ${o.verified ? "bg-emerald-600" : "bg-stone-400"}`}
                >
                  <span
                    className={`absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all ${o.verified ? "left-[22px]" : "left-0.5"}`}
                  />
                </button>
              </label>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
