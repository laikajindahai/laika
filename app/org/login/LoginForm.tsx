"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ngoSession } from "@/lib/session";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // Checked on the server; it sets a signed session cookie for this organization.
      const res = await fetch("/api/org/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: secret }),
      });
      const ok = res.ok;
      if (res.status === 429) {
        setError("Too many tries. Wait a few minutes.");
        setBusy(false);
        return;
      }
      if (ok) {
        const who = (await res.json()) as { id: string; name: string };
        ngoSession.set({ orgId: who.id, name: who.name });
      }
      if (ok) {
        router.replace("/org");
        router.refresh();
        return; // stay busy while the redirect happens
      }
      setError("Email or password is not right.");
    } catch {
      setError("Could not log in. Try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Registered email" error={error || undefined}>
        {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={error ? true : undefined} type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Field label="Password">
        {(id) => <Input id={id} type="password" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />}
      </Field>
      <Button type="submit" variant="primary" loading={busy} disabled={!secret || !email} block>
        Log in
      </Button>
    </form>
  );
}
