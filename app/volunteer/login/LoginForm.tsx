"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkVolunteerLogin } from "@/lib/accounts";
import { volunteerSession } from "@/lib/session";
import { getSnapshotData } from "@/lib/store";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";

export default function VolunteerLoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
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
        return; // stay busy while the redirect happens
      }
      setError("Phone or PIN is not right.");
    } catch {
      setError("Could not log in. Try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Phone" error={error || undefined}>
        {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={error ? true : undefined} type="tel" autoComplete="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} />}
      </Field>
      <Field label="4-digit PIN">
        {(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="current-password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />}
      </Field>
      <Button type="submit" variant="primary" loading={busy} disabled={!phone || pin.length !== 4} block>
        Log in
      </Button>
    </form>
  );
}
