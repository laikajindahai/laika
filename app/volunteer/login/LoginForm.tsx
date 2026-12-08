"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkVolunteerLogin } from "@/lib/accounts";
import { volunteerSession } from "@/lib/session";
import { getSnapshotData } from "@/lib/store";
import { INPUT } from "@/components/Field";

export default function VolunteerLoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    // The PIN is checked here against the hashed PIN in this browser. The server only issues the
    // session cookie. Demo grade, not real authentication.
    const v = await checkVolunteerLogin(getSnapshotData(), phone, pin);
    let ok = false;
    if (v) {
      const res = await fetch("/api/volunteer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volunteer: { id: v.id, name: v.name } }),
      });
      ok = res.ok;
      if (ok) volunteerSession.set({ volunteerId: v.id, name: v.name });
    }
    if (ok) {
      router.replace("/volunteer");
      router.refresh();
    } else {
      setError("Phone or PIN is not right.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="phone" className="text-sm font-semibold">
        Phone
      </label>
      <input
        id="phone"
        type="tel"
        autoFocus
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className={INPUT}
      />
      <label htmlFor="pin" className="text-sm font-semibold">
        4-digit PIN
      </label>
      <input
        id="pin"
        type="password"
        inputMode="numeric"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        className={INPUT}
      />
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button
        disabled={busy || !phone || pin.length !== 4}
        className="rounded-lg bg-stone-950 py-2.5 font-bold text-white disabled:opacity-40"
      >
        Log in
      </button>
    </form>
  );
}
