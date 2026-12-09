"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  formatCheckedDate,
  hasPin,
  LISTING_TYPE_LABEL,
  LISTING_TYPES,
  listingKm,
  listingTel,
  useListings,
  type Listing,
  type ListingType,
} from "@/lib/hospitals";
import { useStore } from "@/lib/store";

// Read-only directory for citizens: tap to call. It shows the imported public listings. A listing that an
// organization has claimed (the Supertails demo) appears once, with a small "Demo access" label.
export default function HelpPage() {
  const data = useStore();
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [msg, setMsg] = useState("");
  const listings = useListings();
  const [lType, setLType] = useState<ListingType | "all">("all");
  const [only24, setOnly24] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(15);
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

  const demoIds = useMemo(() => new Set((data?.orgs ?? []).filter((o) => o.demoAccess && o.listingId).map((o) => o.listingId as string)), [data]);
  const visible = useMemo(() => listings.filter((l) => !l.hidden && l.primaryPhone), [listings]);
  const helplines = useMemo(() => visible.filter((l) => l.citywide), [visible]);
  const places = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visible
      .filter((l) => !l.citywide)
      .filter((l) => lType === "all" || l.type === lType)
      .filter((l) => !only24 || l.open24x7)
      .filter((l) => !q || [l.name, l.area ?? "", l.pincode ?? ""].join(" ").toLowerCase().includes(q))
      .map((l) => ({ l, km: listingKm(l, here) }))
      .sort((a, b) =>
        here
          ? (a.km ?? Infinity) - (b.km ?? Infinity)
          : (b.l.suitabilityScore ?? 0) - (a.l.suitabilityScore ?? 0) || a.l.name.localeCompare(b.l.name),
      );
  }, [visible, lType, only24, query, here]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-5">
      <Link href="/" className="text-sm font-bold text-stone-700 underline">
        ← Home
      </Link>
      <h1 className="text-3xl font-extrabold">Need help now?</h1>
      <p className="text-lg">Tap a card to call.</p>

      {helplines.length > 0 && (
        <section aria-label="Citywide helplines" className="flex flex-col gap-2 rounded-2xl border-2 border-red-800 bg-red-50 p-3">
          <h2 className="text-lg font-extrabold">Citywide helplines</h2>
          {helplines.map((l) => (
            <a key={l.id} href={listingTel(l.primaryPhone as string)} className="flex items-center justify-between gap-3 rounded-xl bg-white p-3 active:bg-stone-100">
              <span className="min-w-0">
                <span className="block font-extrabold leading-tight">{l.name}</span>
                <span className="block font-mono text-sm">{l.primaryPhone}</span>
              </span>
              <span className="shrink-0 rounded-lg bg-emerald-700 px-3 py-2 font-extrabold text-white">📞 Call</span>
            </a>
          ))}
        </section>
      )}

      {!here && (
        <button onClick={locate} className="rounded-2xl border-2 border-stone-950 bg-white p-4 text-lg font-extrabold">
          📍 Show nearest first
        </button>
      )}
      {msg && <p className="text-sm font-bold text-red-800">{msg}</p>}
      {here && <p className="text-sm font-bold text-emerald-800">Sorted by distance from you.</p>}

      {visible.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Vets and rescue places">
          <h2 className="text-xl font-extrabold">Vets and rescue places</h2>
          <div className="flex flex-wrap gap-2">
            {(["all", ...LISTING_TYPES.filter((t) => t !== "helpline")] as const).map((t) => (
              <button
                key={t}
                onClick={() => (setLType(t), setLimit(15))}
                aria-pressed={lType === t}
                className={`rounded-full border-2 border-stone-950 px-3 py-1.5 text-sm font-bold ${lType === t ? "bg-stone-950 text-white" : "bg-white"}`}
              >
                {t === "all" ? "All" : LISTING_TYPE_LABEL[t]}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-base font-bold">
            <input type="checkbox" checked={only24} onChange={(e) => (setOnly24(e.target.checked), setLimit(15))} className="size-5" />
            Open 24x7 (confirmed)
          </label>
          <input
            value={query}
            onChange={(e) => (setQuery(e.target.value), setLimit(15))}
            placeholder="Search by name or area"
            aria-label="Search by name or area"
            className="rounded-xl border-2 border-stone-950 bg-white p-3 text-base"
          />
          {places.slice(0, limit).map(({ l, km }) => (
            <ListingCard key={l.id} l={l} km={km} demo={demoIds.has(l.id)} />
          ))}
          {places.length === 0 && <p className="py-4 text-center text-stone-600">Nothing matches. Try another filter.</p>}
          {places.length > limit && (
            <button onClick={() => setLimit(limit + 15)} className="rounded-2xl border-2 border-stone-950 bg-white p-3 font-extrabold">
              Show more
            </button>
          )}
          <p className="text-xs text-stone-600">
            {here ? "Nearest first." : "Best match first. Tap “Show nearest first” to sort by distance."} These listings come from public sources
            and are not verified. They are not partners of this app.
          </p>
        </section>
      )}
      <p className="text-center text-xs text-stone-500">Demo numbers, not real phones.</p>
    </main>
  );
}

function ListingCard({ l, km, demo }: { l: Listing; km: number | null; demo?: boolean }) {
  const phone = l.primaryPhone as string;
  return (
    <a
      href={listingTel(phone)}
      className="flex items-center justify-between gap-3 rounded-2xl border-2 border-stone-950 bg-white p-4 active:bg-stone-100"
    >
      <div className="min-w-0">
        <p className="text-lg font-extrabold leading-tight">{l.name}</p>
        <p className="text-sm text-stone-700">
          {LISTING_TYPE_LABEL[l.type]}
          {hasPin(l) && km !== null ? ` · ${km.toFixed(1)} km` : ""}
          {l.area ? ` · ${l.area}` : ""}
        </p>
        <p className="font-mono text-sm">{phone}</p>
        <p className="text-sm text-stone-700">
          {l.open24x7 ? "Open 24x7 (confirmed)" : l.open24x7Claimed ? "24x7 claimed (unverified)" : l.hours ?? "Hours not listed"}
          {l.emergency ? " · Emergency care listed" : ""}
        </p>
        {l.ambulanceMentioned && <p className="text-sm text-stone-700">Ambulance mentioned (unverified)</p>}
        <p className="text-sm text-stone-700">{l.speciesHandled.length > 0 ? l.speciesHandled.join(", ") : "Species not listed"}</p>
        {l.rating !== null && (
          <p className="text-xs text-stone-600">
            Google rating {l.rating}
            {l.ratingCount !== null ? ` (${l.ratingCount})` : ""}
            {l.ratingSource ? ` · ${l.ratingSource}` : ""}
          </p>
        )}
        {demo && <p className="text-[11px] font-bold text-sky-800">Demo access</p>}
        <p className="text-[11px] text-stone-500">Unverified listing · last checked {formatCheckedDate(l.dateChecked)}</p>
      </div>
      <span className="shrink-0 rounded-xl bg-emerald-700 px-4 py-3 text-lg font-extrabold text-white">📞 Call</span>
    </a>
  );
}
