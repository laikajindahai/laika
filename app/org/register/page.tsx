"use client";

import { useState } from "react";
import Link from "next/link";
import { emailTaken, ORG_KINDS, registerOrg, SPECIES_OPTIONS } from "@/lib/orgAccounts";
import { fieldErrors, orgSchema } from "@/lib/schemas";
import { Chips, DemoNote, Field, INPUT } from "@/components/Field";

const EMPTY = {
  name: "",
  type: "",
  registrationNumber: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  serviceArea: "",
  kennels: "",
  password: "",
  confirmPassword: "",
};

export default function OrgRegisterPage() {
  const [f, setF] = useState(EMPTY);
  const [species, setSpecies] = useState<string[]>([]);
  const [open24x7, setOpen24x7] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = orgSchema.safeParse({ ...f, species, open24x7: open24x7 ?? undefined });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    if (emailTaken(parsed.data.email)) {
      setErrors({ email: "An organization with this email is already registered" });
      return;
    }
    setErrors({});
    setBusy(true);
    const { confirmPassword: _unused, kennels, ...rest } = parsed.data;
    void _unused;
    const org = await registerOrg({ ...rest, kennels: Number(kennels) });
    setDone(org.name);
    setBusy(false);
  }

  if (done) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6">
        <h1 className="text-2xl font-extrabold">{done} is registered</h1>
        <p className="rounded-lg bg-amber-100 p-3 font-semibold text-amber-950">
          <span className="mr-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold uppercase">Demo</span>
          Pending verification. Cases are not routed to you until you are verified.
        </p>
        <p className="text-sm text-stone-600">
          After you log in, open Settings and use the Verify toggle to approve it for the demo.
        </p>
        <Link href="/org/login" className="rounded-xl bg-stone-950 py-3 text-center font-bold text-white">
          Log in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-lg flex-1 p-6">
      <h1 className="text-2xl font-extrabold">Register your organization</h1>
      <p className="mb-5 text-sm text-stone-600">
        Registered organizations join the verified directory and receive routed cases.
      </p>

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Organization name" error={errors.name}>
          <input className={INPUT} value={f.name} onChange={set("name")} />
        </Field>
        <Field label="Type" error={errors.type}>
          <select className={INPUT} value={f.type} onChange={set("type")}>
            <option value="">Choose a type</option>
            {ORG_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Registration number" error={errors.registrationNumber}>
          <input className={INPUT} value={f.registrationNumber} onChange={set("registrationNumber")} />
        </Field>
        <Field label="Contact person" error={errors.contactPerson}>
          <input className={INPUT} value={f.contactPerson} onChange={set("contactPerson")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" error={errors.phone}>
            <input className={INPUT} type="tel" value={f.phone} onChange={set("phone")} />
          </Field>
          <Field label="Email" error={errors.email}>
            <input className={INPUT} type="email" value={f.email} onChange={set("email")} />
          </Field>
        </div>
        <Field label="Address" error={errors.address}>
          <textarea className={INPUT} rows={2} value={f.address} onChange={set("address")} />
        </Field>
        <Field label="Service area" error={errors.serviceArea} hint="A city or a list of pin codes">
          <input className={INPUT} value={f.serviceArea} onChange={set("serviceArea")} />
        </Field>
        <Field label="Species handled" error={errors.species}>
          <Chips options={SPECIES_OPTIONS} value={species} onChange={setSpecies} />
        </Field>
        <Field label="Kennels / capacity" error={errors.kennels}>
          <input className={INPUT} inputMode="numeric" value={f.kennels} onChange={set("kennels")} />
        </Field>
        <Field label="Open 24x7?" error={errors.open24x7}>
          <div className="flex gap-2">
            {[true, false].map((v) => (
              <button
                type="button"
                key={String(v)}
                aria-pressed={open24x7 === v}
                onClick={() => setOpen24x7(v)}
                className={`flex-1 rounded-lg border py-2.5 font-semibold ${
                  open24x7 === v ? "border-stone-950 bg-stone-950 text-white" : "border-stone-300 bg-white"
                }`}
              >
                {v ? "Yes" : "No"}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" error={errors.password} hint="At least 8 characters">
            <input className={INPUT} type="password" value={f.password} onChange={set("password")} />
          </Field>
          <Field label="Confirm password" error={errors.confirmPassword}>
            <input className={INPUT} type="password" value={f.confirmPassword} onChange={set("confirmPassword")} />
          </Field>
        </div>

        <DemoNote />
        <button disabled={busy} className="rounded-xl bg-stone-950 py-3 text-lg font-bold text-white disabled:opacity-50">
          {busy ? "Registering…" : "Register"}
        </button>
        <Link href="/org/login" className="text-center text-sm text-stone-600 underline">
          Already registered? Log in
        </Link>
      </form>
    </main>
  );
}
