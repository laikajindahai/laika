"use client";

import { useState } from "react";
import Link from "next/link";
import {
  DAY_OPTIONS,
  LANGUAGE_OPTIONS,
  registerVolunteer,
  SKILL_OPTIONS,
  VEHICLE_OPTIONS,
} from "@/lib/volunteers";
import { fieldErrors, volunteerSchema } from "@/lib/schemas";
import { Chips, DemoNote, Field, INPUT } from "@/components/Field";

export default function VolunteerRegisterPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [vehicle, setVehicle] = useState("");
  const [days, setDays] = useState<string[]>([]);
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("18:00");
  const [languages, setLanguages] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = volunteerSchema.safeParse({ name, phone, area, skills, vehicle, days, from, to, languages });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    registerVolunteer(parsed.data);
    setDone(true);
  }

  if (done) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="text-3xl font-extrabold">You&apos;re registered</h1>
        <p className="text-lg text-stone-700">
          Thank you, {name}. You are on shift and can be offered nearby rescues.
        </p>
        <Link href="/" className="rounded-2xl bg-stone-950 py-4 text-lg font-extrabold text-white">
          Back home
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 p-5">
      <Link href="/welcome" className="text-sm font-bold text-stone-700 underline">
        ← Back
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold">Become a volunteer</h1>
      <p className="mb-5 text-sm text-stone-600">Help rescue animals near you. One animal at a time, no spam.</p>

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Name" error={errors.name}>
          <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <input className={INPUT} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Area or pin code" error={errors.area}>
          <input className={INPUT} value={area} onChange={(e) => setArea(e.target.value)} />
        </Field>
        <Field label="Skills" error={errors.skills}>
          <Chips options={SKILL_OPTIONS} value={skills} onChange={setSkills} />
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
        <button className="rounded-2xl bg-stone-950 py-4 text-lg font-extrabold text-white">Register</button>
      </form>
    </main>
  );
}
