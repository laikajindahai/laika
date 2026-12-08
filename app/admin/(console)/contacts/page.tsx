"use client";

import { useMemo, useState } from "react";
import {
  addExtraContact,
  buildDirectory,
  removeExtraContact,
  SERVICE_LABEL,
  TYPE_ORDER,
  telHref,
  useExtraContacts,
} from "@/lib/contacts";
import { useStore } from "@/lib/store";
import type { ServiceType } from "@/lib/types";
import { Field, INPUT } from "@/components/Field";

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

// The directory citizens see on /help: NGOs (from their registrations), public services, and any
// contact added here. Admin-added contacts can be removed.
export default function AdminContactsPage() {
  const data = useStore();
  const extras = useExtraContacts();
  const [type, setType] = useState<ServiceType | "all">("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", role: "", type: "NGO" as ServiceType, phone: "", area: "", hours: "", services: "" });
  const [err, setErr] = useState("");

  const entries = useMemo(() => buildDirectory(data?.orgs ?? [], extras), [data, extras]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => type === "all" || e.type === type)
      .filter((e) => !q || [e.name, e.role, e.area, e.phone, ...e.services].join(" ").toLowerCase().includes(q))
      .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.name.localeCompare(b.name));
  }, [entries, type, query]);

  function add() {
    if (!form.name.trim() || !form.phone.trim() || !form.area.trim()) {
      setErr("Name, phone and area are required.");
      return;
    }
    addExtraContact({
      name: form.name.trim(),
      role: form.role.trim() || "Contact",
      type: form.type,
      phone: form.phone.trim(),
      area: form.area.trim(),
      hours: form.hours.trim() || "Hours not listed",
      services: form.services.split(",").map((s) => s.trim()).filter(Boolean),
    });
    setForm({ name: "", role: "", type: "NGO", phone: "", area: "", hours: "", services: "" });
    setErr("");
    setAdding(false);
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Contacts directory</h1>
        <button
          onClick={() => setAdding((a) => !a)}
          className="rounded-lg bg-stone-950 px-4 py-2 text-sm font-bold text-white"
        >
          {adding ? "Cancel" : "Add a contact"}
        </button>
      </div>
      <p className="mb-5 text-sm text-stone-500">
        NGOs appear here from their registrations (verify them under NGOs). Demo numbers only.
      </p>

      {adding && (
        <div className="mb-6 grid gap-3 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2">
          <Field label="Name">
            <input className={INPUT} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Role">
            <input className={INPUT} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          </Field>
          <Field label="Type">
            <select className={INPUT} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ServiceType })}>
              {TYPE_ORDER.map((t) => (
                <option key={t} value={t}>
                  {SERVICE_LABEL[t]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone">
            <input className={INPUT} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Area">
            <input className={INPUT} value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
          </Field>
          <Field label="Hours">
            <input className={INPUT} value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Services (comma separated)">
              <input className={INPUT} value={form.services} onChange={(e) => setForm({ ...form, services: e.target.value })} />
            </Field>
          </div>
          {err && <p className="text-sm font-bold text-red-700 sm:col-span-2">{err}</p>}
          <button onClick={add} className="rounded-lg bg-stone-950 py-2.5 font-bold text-white sm:col-span-2">
            Save contact
          </button>
        </div>
      )}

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
        {shown.map((e) => (
          <article key={e.id} className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-extrabold">{e.name}</h2>
                <p className="text-sm text-stone-600">{e.role}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="rounded-full bg-stone-900 px-2.5 py-1 text-xs font-bold text-white">{SERVICE_LABEL[e.type]}</span>
                {e.source === "ngo" && !e.verified && (
                  <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                    Pending verification
                  </span>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-[64px_1fr] gap-y-1 text-sm">
              <dt className="text-stone-500">Area</dt>
              <dd>{e.area}</dd>
              <dt className="text-stone-500">Hours</dt>
              <dd>{e.hours}</dd>
              <dt className="text-stone-500">Phone</dt>
              <dd className="font-mono">{e.phone}</dd>
            </dl>
            <div className="flex flex-wrap gap-1.5">
              {e.services.map((s) => (
                <span key={s} className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                  {s}
                </span>
              ))}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <a href={telHref(e.phone)} className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white">
                Call
              </a>
              <CopyButton text={e.phone} />
              {e.source === "custom" && (
                <button
                  onClick={() => removeExtraContact(e.id)}
                  className="rounded-md border border-red-700 px-3 py-2 text-sm font-bold text-red-800"
                >
                  Remove
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {shown.length === 0 && <p className="py-10 text-center text-stone-500">No contacts match.</p>}
    </main>
  );
}
