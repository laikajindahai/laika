"use client";

import { updateOrg } from "@/lib/store";
import { useNgo } from "@/lib/useNgo";
import { SERVICE_LABEL } from "@/lib/contacts";

// This NGO's own profile and capacity. Kennels used can be adjusted here.
export default function NgoProfilePage() {
  const { data, org } = useNgo();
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
            <span className="text-stone-500"> of {org.kennels.total} kennels free</span>
          </p>
          <div className="flex items-center gap-2">
            <span className="text-sm text-stone-600">Kennels in use: {org.kennels.used}</span>
            <button
              aria-label="One fewer kennel in use"
              onClick={() => setUsed(org.kennels.used - 1)}
              className="h-9 w-9 rounded-lg border border-stone-400 text-lg font-bold hover:bg-stone-100"
            >
              −
            </button>
            <button
              aria-label="One more kennel in use"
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
          {row("Type", SERVICE_LABEL[org.type])}
          {row("Registration no.", org.registrationNumber)}
          {row("Contact person", org.contactPerson)}
          {row("Phone", org.phone)}
          {row("Email", org.email)}
          {row("Address", org.address)}
          {row("Service area", org.serviceArea)}
          {row("Species handled", org.species.join(", "))}
          {row("Open 24x7", org.open24x7 ? "Yes" : "No")}
          {row("Location", `${org.lat.toFixed(4)}, ${org.lng.toFixed(4)}`)}
        </dl>
      </section>
    </main>
  );
}
