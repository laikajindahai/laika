"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminSession } from "@/lib/session";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";

export default function AdminLoginForm() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      // The key is checked on the server: ADMIN_ACCESS_KEY or the demo key.
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      if (res.ok) {
        adminSession.set({ name: "Platform admin" });
        router.replace("/admin");
        router.refresh();
        return; // stay busy while the redirect happens
      }
      setError(res.status === 429 ? "Too many tries. Wait 10 minutes and try again." : "That key is not right.");
    } catch {
      setError("Could not reach the server. Try again.");
    }
    sending.current = false;
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Admin access key" error={error || undefined}>
        {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={error ? true : undefined} type="password" autoFocus value={key} onChange={(e) => setKey(e.target.value)} />}
      </Field>
      <Button type="submit" variant="primary" loading={busy} disabled={!key}>
        Enter
      </Button>
    </form>
  );
}
