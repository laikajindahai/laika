"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkLogin } from "@/lib/orgAccounts";
import { setOrgSession } from "@/lib/orgSession";
import { INPUT } from "@/components/Field";

type Mode = "account" | "key";

export default function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("account");
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState(""); // password, or the access key
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function post(body: object) {
    return fetch("/api/org/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");

    let ok = false;
    if (mode === "key") {
      ok = (await post({ key: secret })).ok;
      if (ok) setOrgSession({ name: "Demo access" });
    } else {
      // The account lives in this browser, so the password is checked here. The server only
      // issues the session cookie. Demo grade, not real authentication.
      const org = await checkLogin(email, secret);
      if (org) {
        ok = (await post({ account: { id: org.id, name: org.name } })).ok;
        if (ok) setOrgSession({ orgId: org.id, name: org.name });
      }
    }

    if (ok) {
      router.replace("/org");
      router.refresh();
    } else {
      setError(mode === "key" ? "That key is not right." : "Email or password is not right.");
      setBusy(false);
    }
  }

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setError("");
        setSecret("");
      }}
      className={`flex-1 rounded-md py-1.5 text-sm font-semibold ${mode === m ? "bg-white shadow-sm" : "text-stone-600"}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex gap-1 rounded-lg bg-stone-200 p-1">
        {tab("account", "Email and password")}
        {tab("key", "Access key")}
      </div>

      {mode === "account" && (
        <>
          <label htmlFor="email" className="text-sm font-semibold">
            Registered email
          </label>
          <input
            id="email"
            type="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={INPUT}
          />
        </>
      )}

      <label htmlFor="secret" className="text-sm font-semibold">
        {mode === "key" ? "Organization access key" : "Password"}
      </label>
      <input
        id="secret"
        type="password"
        autoFocus={mode === "key"}
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        className={INPUT}
      />

      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button
        disabled={busy || !secret || (mode === "account" && !email)}
        className="rounded-lg bg-stone-950 py-2.5 font-bold text-white disabled:opacity-40"
      >
        Enter
      </button>
    </form>
  );
}
