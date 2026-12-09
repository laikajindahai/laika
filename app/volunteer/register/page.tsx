"use client";

import { useState } from "react";
import Link from "next/link";
import { hashSecret, phoneTaken, randomSalt } from "@/lib/accounts";
import { fieldErrors, volunteerSchema } from "@/lib/schemas";
import { addVolunteer, getSnapshotData, useStore } from "@/lib/store";
import { ORG_KIND_LABEL, type VolunteerRec } from "@/lib/types";
import {
  ANIMAL_OPTIONS,
  DAY_OPTIONS,
  LANGUAGE_OPTIONS,
  SKILL_OPTIONS,
  VEHICLE_OPTIONS,
} from "@/lib/volunteers";
import { Chips, DemoNote, Field, INPUT } from "@/components/Field";

export default function VolunteerRegisterPage() {
  const data = useStore();
  const [orgId, setOrgId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [area, setArea] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [animals, setAnimals] = useState<string[]>([]);
  const [vehicle, setVehicle] = useState("");
  const [days, setDays] = useState<string[]>([]);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("18:00");
  const [languages, setLanguages] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = volunteerSchema.safeParse({
      orgId, name, phone, pin, confirmPin, area, skills, animals, vehicle, days, from, to, languages,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    const snap = getSnapshotData();
    if (phoneTaken(snap, parsed.data.phone)) {
      setErrors({ phone: "A volunteer with this phone is already registered" });
      return;
    }
    setErrors({});
    setBusy(true);
    const org = snap.orgs.find((o) => o.id === parsed.data.orgId);
    const d = parsed.data;
    const salt = randomSalt();
    const rec: VolunteerRec = {
      id: `vol-${Date.now().toString(36)}`,
      orgId: d.orgId,
      name: d.name,
      phone: d.phone,
      area: d.area,
      // Their base is near the NGO they volunteer with (there is no geocoding here).
      lat: (org?.lat ?? 12.9716) + (Math.random() - 0.5) * 0.02,
      lng: (org?.lng ?? 77.5946) + (Math.random() - 0.5) * 0.02,
      skills: d.skills,
      animals: d.animals,
      vehicle: d.vehicle,
      days: d.days,
      from: d.from,
      to: d.to,
      languages: d.languages,
      onShift: false,
      approval: "pending", // the organization approves the request first
      reliability: 0.7, // private: only nudges matching
      salt,
      pinHash: await hashSecret(d.pin, salt), // never the plain PIN
      createdAt: new Date().toISOString(),
    };
    addVolunteer(rec);
    setDone(true);
    setBusy(false);
  }

  if (done) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="text-3xl font-extrabold">You&apos;re registered</h1>
        <p className="text-lg text-stone-700">
          Thank you, {name}. Your request to join is waiting for the organization to approve it. You can log in with your phone and PIN meanwhile.
        </p>
        <Link href="/volunteer/login" className="rounded-2xl bg-stone-950 py-4 text-lg font-extrabold text-white">
          Log in
        </Link>
      </main>
    );
  }

  const verified = (data?.orgs ?? []).filter((o) => o.verified);

  return (
    <main className="mx-auto w-full max-w-md flex-1 p-5">
      <Link href="/welcome" className="text-sm font-bold text-stone-700 underline">
        ← Back
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold">Become a volunteer</h1>
      <p className="mb-5 text-sm text-stone-600">Help rescue animals near you. The organization you join assigns you tasks, one at a time, once it approves you.</p>

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Join an organization" error={errors.orgId}>
          <select className={INPUT} value={orgId} onChange={(e) => setOrgId(e.target.value)}>
            <option value="">Choose an organization</option>
            {verified.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({ORG_KIND_LABEL[o.type]})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Name" error={errors.name}>
          <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <input className={INPUT} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="4-digit PIN" error={errors.pin}>
            <input
              className={INPUT}
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Field label="Confirm PIN" error={errors.confirmPin}>
            <input
              className={INPUT}
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
        </div>
        <Field label="Area or pin code" error={errors.area}>
          <input className={INPUT} value={area} onChange={(e) => setArea(e.target.value)} />
        </Field>
        <Field label="Skills" error={errors.skills}>
          <Chips options={SKILL_OPTIONS} value={skills} onChange={setSkills} />
        </Field>
        <Field label="Animals you can handle" error={errors.animals}>
          <Chips options={ANIMAL_OPTIONS} value={animals} onChange={setAnimals} />
        </Field>
        <Field label="Vehicle" error={errors.vehicle}>
          <div className="flex flex-wrap gap-2">
            {VEHICLE_OPTIONS.map((v) => (
              <button
                type="button"
                key={v.value}
                aria-pressed={vehicle === v.value}
                onClick={() => setVehicle(v.value)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
                  vehicle === v.value ? "border-stone-950 bg-stone-950 text-white" : "border-stone-300 bg-white"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Availability: days" error={errors.days}>
          <Chips options={DAY_OPTIONS} value={days} onChange={setDays} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" error={errors.from}>
            <input className={INPUT} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To" error={errors.to}>
            <input className={INPUT} type="time" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <Field label="Languages" error={errors.languages}>
          <Chips options={LANGUAGE_OPTIONS} value={languages} onChange={setLanguages} />
        </Field>

        <DemoNote />
        <button disabled={busy} className="rounded-2xl bg-stone-950 py-4 text-lg font-extrabold text-white disabled:opacity-50">
          Register
        </button>
        <Link href="/volunteer/login" className="text-center text-sm text-stone-600 underline">
          Already registered? Log in
        </Link>
      </form>
    </main>
  );
}
