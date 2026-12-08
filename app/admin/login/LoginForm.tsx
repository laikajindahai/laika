"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminSession } from "@/lib/session";
import { INPUT } from "@/components/Field";

export default function AdminLoginForm() {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    // The key is checked on the server, against ADMIN_ACCESS_KEY.
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    if (res.ok) {
      adminSession.set({ name: "Platform admin" });
      router.replace("/admin");
      router.refresh();
    } else {
      setError("That key is not right.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="key" className="text-sm font-semibold">
        Admin access key
      </label>
      <input id="key" type="password" autoFocus value={key} onChange={(e) => setKey(e.target.value)} className={INPUT} />
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button disabled={busy || !key} className="rounded-lg bg-stone-950 py-2.5 font-bold text-white disabled:opacity-40">
        Enter
      </button>
    </form>
  );
}
