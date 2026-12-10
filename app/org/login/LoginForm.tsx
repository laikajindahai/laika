"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkNgoLogin } from "@/lib/accounts";
import { ngoSession } from "@/lib/session";
import { getSnapshotData } from "@/lib/store";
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
      // The account lives in this browser, so the password is checked here. The server only issues the
      // session cookie. Demo grade, not real authentication.
      const org = await checkNgoLogin(getSnapshotData(), email, secret);
      let ok = false;
      if (org) {
        ok = (
          await fetch("/api/org/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ account: { id: org.id, name: org.name } }),
          })
        ).ok;
        if (ok) ngoSession.set({ orgId: org.id, name: org.name });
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
