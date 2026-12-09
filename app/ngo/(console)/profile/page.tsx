"use client";

import { updateOrg } from "@/lib/store";
import { useNgo } from "@/lib/useNgo";
import { useState } from "react";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ORG_KIND_LABEL } from "@/lib/types";

// This organization's own profile and capacity. Capacity used and the contact phone can be changed here.
export default function NgoProfilePage() {
  const { data, org } = useNgo();
  const [phone, setPhone] = useState<string | null>(null);
  if (!data || !org) return <p className="p-8 text-stone-500">Loading…</p>;

  const free = org.kennels.total - org.kennels.used;
  const setUsed = (used: number) =>
    updateOrg(org.id, { kennels: { total: org.kennels.total, used: Math.min(org.kennels.total, Math.max(0, used)) } });
  const row = (label: string, value: string) => (
    <div className="grid grid-cols-[150px_1fr] gap-2 border-b border-stone-100 py-2 text-sm last:border-0">
      <dt className="text-stone-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Profile</h1>
      <p className="mb-6 text-sm text-stone-500">
        {org.verified ? "Verified by the platform." : "Pending verification by the platform admin."}
      </p>

      <section className="mb-6 rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-2 text-lg font-extrabold">Capacity</h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>
            <span className="text-3xl font-extrabold">{free}</span>
            <span className="text-stone-500"> of {org.kennels.total} {org.type === "ngo" ? "foster places" : "kennels"} free</span>
          </p>
          <div className="flex items-center gap-2">
            <span className="text-sm text-stone-600">{org.type === "ngo" ? "Foster places" : "Kennels"} in use: {org.kennels.used}</span>
            <button
              aria-label="One fewer in use"
              onClick={() => setUsed(org.kennels.used - 1)}
              className="h-9 w-9 rounded-lg border border-stone-400 text-lg font-bold hover:bg-stone-100"
            >
              −
            </button>
            <button
              aria-label="One more in use"
              onClick={() => setUsed(org.kennels.used + 1)}
              className="h-9 w-9 rounded-lg border border-stone-400 text-lg font-bold hover:bg-stone-100"
            >
              +
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-2 text-lg font-extrabold">Organization</h2>
        <dl>
          {row("Name", org.name)}
          {row("Type", ORG_KIND_LABEL[org.type])}
          {org.demoAccess && row("Account", DEMO_ACCESS_LABEL)}
          {row("Registration no.", org.registrationNumber)}
          {row("Contact person", org.contactPerson)}
          <div className="grid grid-cols-[150px_1fr] items-center gap-2 border-b border-stone-100 py-2 text-sm">
            <dt className="text-stone-500">Phone</dt>
            <dd className="flex gap-2">
              <input
                aria-label="Contact phone"
                value={phone ?? org.phone}
                onChange={(e) => setPhone(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-stone-300 px-2 py-1 font-medium"
              />
              {phone !== null && phone.trim() !== org.phone && phone.trim().length >= 8 && (
                <button
                  onClick={() => {
                    updateOrg(org.id, { phone: phone.trim() });
                    setPhone(null);
                  }}
                  className="rounded-md bg-stone-950 px-3 py-1 text-sm font-bold text-white"
                >
                  Save
                </button>
              )}
            </dd>
          </div>
          {row("Email", org.email)}
          {row("Address", org.address)}
          {row("Service area", org.serviceArea)}
          {row("Species handled", org.species.join(", "))}
          {row("Open 24x7", org.open24x7 ? "Yes" : "No")}
          {org.type !== "ngo" && row("Emergency services", org.emergency ? "Yes" : "No")}
          {row("Location", `${org.lat.toFixed(4)}, ${org.lng.toFixed(4)}`)}
        </dl>
      </section>
    </main>
  );
}
