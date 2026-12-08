"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/org/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    if (res.ok) {
      router.replace("/org");
      router.refresh();
    } else {
      setError("That key is not right.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="key" className="text-sm font-semibold">
        Organization access key
      </label>
      <input
        id="key"
        type="password"
        autoFocus
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className="rounded-lg border border-stone-400 bg-white px-3 py-2.5"
      />
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button
        disabled={busy || !key}
        className="rounded-lg bg-stone-950 py-2.5 font-bold text-white disabled:opacity-40"
      >
        Enter
      </button>
    </form>
  );
}
