"use client";

import { useMemo, useState } from "react";
import { directory, SERVICE_LABEL, TYPE_ORDER, telHref } from "@/lib/contacts";
import { useRegisteredOrgs } from "@/lib/orgAccounts";
import type { ServiceType } from "@/lib/types";

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      // clipboard blocked: the number is still visible on the card
    }
  }
  return (
    <button onClick={copy} className="rounded-md border border-stone-400 px-3 py-2 text-sm font-bold hover:bg-stone-100">
      {done ? "Copied" : "Copy number"}
    </button>
  );
}

export default function ContactsPage() {
  const [type, setType] = useState<ServiceType | "all">("all");
  const [query, setQuery] = useState("");
  const regs = useRegisteredOrgs();
  const entries = useMemo(() => directory(regs), [regs]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => type === "all" || e.type === type)
      .filter(
        (e) =>
          !q ||
          [e.org.name, e.contact.name, e.contact.role, e.org.area, e.contact.phone, ...e.contact.services]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.org.name.localeCompare(b.org.name));
  }, [entries, type, query]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Contacts</h1>
      <p className="mb-5 text-sm text-stone-500">Verified rescue contacts across Bengaluru. Demo numbers only.</p>

      <div className="mb-5 flex flex-wrap gap-2">
        <select
          aria-label="Type"
          value={type}
          onChange={(e) => setType(e.target.value as ServiceType | "all")}
          className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All types</option>
          {TYPE_ORDER.map((t) => (
            <option key={t} value={t}>
              {SERVICE_LABEL[t]}
            </option>
          ))}
        </select>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, area, service or number"
          className="min-w-64 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {shown.map(({ contact, org, type: t }) => (
          <article key={contact.id} className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-extrabold">{org.name}</h2>
                <p className="text-sm text-stone-600">
                  {contact.name} · {contact.role}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-full bg-stone-900 px-2.5 py-1 text-xs font-bold text-white">
                  {SERVICE_LABEL[t]}
                </span>
                {!org.verified && (
                  <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                    Pending verification
                  </span>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-[64px_1fr] gap-y-1 text-sm">
              <dt className="text-stone-500">Area</dt>
              <dd>{org.area}</dd>
              <dt className="text-stone-500">Hours</dt>
              <dd>{contact.hours}</dd>
              <dt className="text-stone-500">Phone</dt>
              <dd className="font-mono">{contact.phone}</dd>
            </dl>
            <div className="flex flex-wrap gap-1.5">
              {contact.services.map((s) => (
                <span key={s} className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                  {s}
                </span>
              ))}
            </div>
            <div className="mt-auto flex gap-2">
              <a href={telHref(contact.phone)} className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white">
                Call
              </a>
              <CopyButton text={contact.phone} />
            </div>
          </article>
        ))}
      </div>
      {shown.length === 0 && <p className="py-10 text-center text-stone-500">No contacts match.</p>}
    </main>
  );
}
