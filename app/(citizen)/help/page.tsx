"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { directory, SERVICE_LABEL, TYPE_ORDER, telHref } from "@/lib/contacts";
import { useRegisteredOrgs } from "@/lib/orgAccounts";
import { distanceKm } from "@/lib/routing";

export default function HelpPage() {
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [msg, setMsg] = useState("");
  const regs = useRegisteredOrgs();
  // Only verified organizations are shown to the public.
  const entries = useMemo(() => directory(regs).filter((e) => e.org.verified), [regs]);

  function locate() {
    if (!navigator.geolocation) {
      setMsg("Location is not available on this phone.");
      return;
    }
    setMsg("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere({ lat: p.coords.latitude, lng: p.coords.longitude });
        setMsg("");
      },
      () => setMsg("Could not get your location."),
      { timeout: 8000 },
    );
  }

  // If the browser already has permission, sort by nearest without asking again.
  useEffect(() => {
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((s) => {
        if (s.state === "granted") locate();
      })
      .catch(() => {});
  }, []);

  const groups = useMemo(
    () =>
      TYPE_ORDER.map((type) => ({
        type,
        items: entries
          .filter((e) => e.type === type)
          .map((e) => ({
            ...e,
            km: here ? distanceKm(here.lat, here.lng, e.contact.lat, e.contact.lng) : null,
          }))
          .sort((a, b) => (a.km !== null && b.km !== null ? a.km - b.km : a.org.name.localeCompare(b.org.name))),
      })),
    [here, entries],
  );

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-5">
      <Link href="/" className="text-sm font-bold text-stone-700 underline">
        ← Home
      </Link>
      <h1 className="text-3xl font-extrabold">Need help now?</h1>
      <p className="text-lg">Tap a card to call.</p>

      {!here && (
        <button onClick={locate} className="rounded-2xl border-2 border-stone-950 bg-white p-4 text-lg font-extrabold">
          📍 Show nearest first
        </button>
      )}
      {msg && <p className="text-sm font-bold text-red-800">{msg}</p>}
      {here && <p className="text-sm font-bold text-emerald-800">Sorted by distance from you.</p>}

      {groups.map((g) => (
        <section key={g.type} className="flex flex-col gap-2">
          <h2 className="text-xl font-extrabold">{SERVICE_LABEL[g.type]}</h2>
          {g.items.map(({ contact, org, km }) => (
            <a
              key={contact.id}
              href={telHref(contact.phone)}
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-stone-950 bg-white p-4 active:bg-stone-100"
            >
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-tight">{org.name}</p>
                <p className="text-sm text-stone-700">
                  {contact.hours}
                  {km !== null ? ` · ${km.toFixed(1)} km` : ""}
                </p>
                <p className="font-mono text-sm">{contact.phone}</p>
              </div>
              <span className="shrink-0 rounded-xl bg-emerald-700 px-4 py-3 text-lg font-extrabold text-white">
                📞 Call
              </span>
            </a>
          ))}
        </section>
      ))}
      <p className="text-center text-xs text-stone-500">Demo numbers, not real phones.</p>
    </main>
  );
}
