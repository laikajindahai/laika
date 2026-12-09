"use client";

import { useState } from "react";
import Link from "next/link";
import { emailTaken, hashSecret, randomSalt } from "@/lib/accounts";
import { addOrg, getSnapshotData } from "@/lib/store";
import { ORG_KIND_LABEL, ORG_KINDS, type Org } from "@/lib/types";
import { fieldErrors, orgSchema } from "@/lib/schemas";
import { Chips, DemoNote, Field, INPUT } from "@/components/Field";

const SPECIES_OPTIONS = ["dog", "cat", "cow", "bird", "snake", "other"] as const;
const CITY_CENTRE = { lat: 12.9716, lng: 77.5946 };

const EMPTY = {
  name: "",
  type: "",
  registrationNumber: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  serviceArea: "",
  location: "",
  kennels: "",
  password: "",
  confirmPassword: "",
};

export default function OrgRegisterPage() {
  const [f, setF] = useState(EMPTY);
  const [species, setSpecies] = useState<string[]>([]);
  const [open24x7, setOpen24x7] = useState<boolean | null>(null);
  const [emergency, setEmergency] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = orgSchema.safeParse({ ...f, species, open24x7: open24x7 ?? undefined, emergency: emergency ?? undefined });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    if (emailTaken(getSnapshotData(), parsed.data.email)) {
      setErrors({ email: "An organization with this email is already registered" });
      return;
    }
    setErrors({});
    setBusy(true);
    const d = parsed.data;
    const [lat, lng] = d.location ? d.location.split(",").map((x) => Number(x.trim())) : [CITY_CENTRE.lat, CITY_CENTRE.lng];
    const salt = randomSalt();
    const org: Org = {
      id: `org-${Date.now().toString(36)}`,
      name: d.name,
      type: d.type,
      registrationNumber: d.registrationNumber,
      contactPerson: d.contactPerson,
      phone: d.phone,
      email: d.email,
      address: d.address,
      serviceArea: d.serviceArea,
      lat,
      lng,
      species: d.species,
      kennels: { total: Number(d.kennels), used: 0 },
      open24x7: d.open24x7,
      emergency: d.type === "ngo" ? undefined : (d.emergency ?? false),
      salt,
      passwordHash: await hashSecret(d.password, salt), // never the plain password
      verified: false,
      createdAt: new Date().toISOString(),
    };
    addOrg(org);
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
          The platform admin approves new organizations. Until then you can log in and set up your profile and volunteers.
        </p>
        <Link href="/ngo/login" className="rounded-xl bg-stone-950 py-3 text-center font-bold text-white">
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
        <Field label="Type (required)" error={errors.type}>
          <select className={INPUT} value={f.type} onChange={set("type")}>
            <option value="">Choose a type</option>
            {ORG_KINDS.map((k) => (
              <option key={k} value={k}>
                {ORG_KIND_LABEL[k]}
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
        <Field label="Location (optional)" error={errors.location} hint="lat,lng, for example 12.9352, 77.6245. Blank means central Bengaluru. Used to decide which cases are near you.">
          <input className={INPUT} value={f.location} onChange={set("location")} />
        </Field>
        <Field label="Species handled" error={errors.species}>
          <Chips options={SPECIES_OPTIONS} value={species} onChange={setSpecies} />
        </Field>
        <Field label={f.type === "ngo" ? "Foster capacity" : "Kennels"} error={errors.kennels}>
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
        {(f.type === "hospital" || f.type === "veterinarian") && (
          <Field label="Emergency services?">
            <div className="flex gap-2">
              {[true, false].map((v) => (
                <button
                  type="button"
                  key={String(v)}
                  aria-pressed={emergency === v}
                  onClick={() => setEmergency(v)}
                  className={`flex-1 rounded-lg border py-2.5 font-semibold ${
                    emergency === v ? "border-stone-950 bg-stone-950 text-white" : "border-stone-300 bg-white"
                  }`}
                >
                  {v ? "Yes" : "No"}
                </button>
              ))}
            </div>
          </Field>
        )}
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
        <Link href="/ngo/login" className="text-center text-sm text-stone-600 underline">
          Already registered? Log in
        </Link>
      </form>
    </main>
  );
}
