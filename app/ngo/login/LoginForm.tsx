"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkNgoLogin } from "@/lib/accounts";
import { ngoSession } from "@/lib/session";
import { getSnapshotData } from "@/lib/store";
import { INPUT } from "@/components/Field";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    // The account lives in this browser, so the password is checked here. The server only issues the
    // session cookie. Demo grade, not real authentication.
    const org = await checkNgoLogin(getSnapshotData(), email, secret);
    let ok = false;
    if (org) {
      ok = (
        await fetch("/api/ngo/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account: { id: org.id, name: org.name } }),
        })
      ).ok;
      if (ok) ngoSession.set({ orgId: org.id, name: org.name });
    }
    if (ok) {
      router.replace("/ngo");
      router.refresh();
    } else {
      setError("Email or password is not right.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-semibold">
        Registered email
      </label>
      <input id="email" type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />

      <label htmlFor="secret" className="text-sm font-semibold">
        Password
      </label>
      <input id="secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} className={INPUT} />

      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button disabled={busy || !secret || !email} className="rounded-lg bg-stone-950 py-2.5 font-bold text-white disabled:opacity-40">
        Enter
      </button>
    </form>
  );
}
