"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { volunteerSession } from "@/lib/session";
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
      // Checked on the server; it sets a signed session cookie for this volunteer.
      const res = await fetch("/api/volunteer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, pin }),
      });
      const ok = res.ok;
      if (res.status === 429) {
        setError("Too many tries. Wait a few minutes.");
        setBusy(false);
        return;
      }
      if (ok) {
        const who = (await res.json()) as { id: string; name: string };
        volunteerSession.set({ volunteerId: who.id, name: who.name });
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
