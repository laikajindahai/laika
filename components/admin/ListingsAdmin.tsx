"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import DemoBadge from "@/components/DemoBadge";
import MapBoundary from "@/components/maps/MapBoundary";
import {
  importListings,
  LISTING_TYPE_LABEL,
  LISTING_TYPES,
  listingTel,
  setListingHidden,
  useListings,
  type ImportResult,
  type ListingType,
} from "@/lib/hospitals";

const ListingsMap = dynamic(() => import("@/components/maps/ListingsMap"), {
  ssr: false,
  loading: () => <div className="h-56 w-full animate-pulse rounded-xl bg-stone-200" />,
});

const PAGE = 30;

function CopyNumber({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // clipboard blocked: the number is still on screen
        }
      }}
      className="rounded-md border border-stone-400 px-3 py-2 text-sm font-bold hover:bg-stone-100"
    >
      {done ? "Copied" : "Copy number"}
    </button>
  );
}

// Directory listings imported from public sources. Unverified, not onboarded, never offered cases.
export default function ListingsAdmin() {
  const listings = useListings();
  const [type, setType] = useState<ListingType | "all">("all");
  const [zone, setZone] = useState("all");
  const [only24, setOnly24] = useState(false);
  const [hasPhone, setHasPhone] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const zones = useMemo(() => [...new Set(listings.map((l) => l.zone).filter((z): z is string => Boolean(z)))].sort(), [listings]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings
      .filter((l) => showHidden || !l.hidden)
      .filter((l) => type === "all" || l.type === type)
      .filter((l) => zone === "all" || l.zone === zone)
      .filter((l) => !only24 || l.open24x7)
      .filter((l) => !hasPhone || l.primaryPhone)
      .filter((l) => !q || [l.name, l.area ?? "", l.pincode ?? "", l.address ?? ""].join(" ").toLowerCase().includes(q))
      .sort((a, b) => (b.suitabilityScore ?? 0) - (a.suitabilityScore ?? 0) || a.name.localeCompare(b.name));
  }, [listings, type, zone, only24, hasPhone, showHidden, query]);
  const mapped = useMemo(() => shown.filter((l) => !l.hidden), [shown]);

  async function runImport() {
    setBusy(true);
    setErr("");
    try {
      setResult(await importListings());
    } catch {
      setErr("Could not load data/hospitals.json.");
    }
    setBusy(false);
  }

  const sel = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";

  return (
    <section>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-extrabold">Contacts directory</h1>
          <DemoBadge note="Admin only" />
        </div>
        <button
          onClick={runImport}
          disabled={busy}
          className="rounded-lg border border-stone-400 bg-white px-4 py-2 text-sm font-bold hover:bg-stone-100 disabled:opacity-50"
        >
          {busy ? "Importing…" : "Import hospitals"}
        </button>
      </div>
      <p className="mb-3 text-sm text-stone-600">
        Listings come from public sources, are unverified, and these places are not onboarded partners.
      </p>
      {result && (
        <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
          Imported {result.imported}, updated {result.updated}, skipped {result.skipped} (already up to date).
        </p>
      )}
      {err && <p className="mb-3 text-sm font-bold text-red-700">{err}</p>}

      {listings.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No listings yet. Press Import hospitals to load them.
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select aria-label="Listing type" value={type} onChange={(e) => (setType(e.target.value as ListingType | "all"), setLimit(PAGE))} className={sel}>
              <option value="all">All types</option>
              {LISTING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LISTING_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
            <select aria-label="Zone" value={zone} onChange={(e) => (setZone(e.target.value), setLimit(PAGE))} className={sel}>
              <option value="all">All zones</option>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <input
              value={query}
              onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))}
              placeholder="Search name, area or pincode"
              className="min-w-56 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={only24} onChange={(e) => setOnly24(e.target.checked)} /> Open 24x7 (confirmed)
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={hasPhone} onChange={(e) => setHasPhone(e.target.checked)} /> Has phone
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show hidden
            </label>
          </div>

          <div className="mb-4">
            <MapBoundary>
              <ListingsMap listings={mapped} />
            </MapBoundary>
            <p className="mt-1 text-xs text-stone-500">
              {mapped.filter((l) => !l.citywide).length} pins. Citywide listings have no pin.
            </p>
          </div>

          <p className="mb-2 text-sm text-stone-600">
            Showing {Math.min(limit, shown.length)} of {shown.length}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {shown.slice(0, limit).map((l) => (
              <article key={l.id} className={`flex flex-col gap-2 rounded-xl border border-stone-200 bg-white p-4 ${l.hidden ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-extrabold leading-tight">{l.name}</h3>
                    <p className="text-sm text-stone-600">
                      {l.citywide ? "Citywide" : l.area ?? "Area not listed"}
                      {l.pincode ? ` · ${l.pincode}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="rounded-full bg-stone-900 px-2.5 py-1 text-xs font-bold text-white">{LISTING_TYPE_LABEL[l.type]}</span>
                    <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">Unverified listing</span>
                  </div>
                </div>
                <p className="text-sm">
                  {l.primaryPhone ? <span className="font-mono">{l.phones.join(" · ")}</span> : <span className="text-stone-500">Phone not listed</span>}
                  {l.open24x7 && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-bold text-emerald-900">Open 24x7 (confirmed)</span>}
                  {l.open24x7Claimed && <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-700">24x7 claimed (unverified)</span>}
                  {l.sameNameAsAnother && <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-700">Same name as another listing</span>}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {l.primaryPhone && (
                    <>
                      <a href={listingTel(l.primaryPhone)} className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white">
                        Call
                      </a>
                      <CopyNumber text={l.primaryPhone} />
                    </>
                  )}
                  <button
                    onClick={() => setListingHidden(l.id, !l.hidden)}
                    className="rounded-md border border-stone-400 px-3 py-2 text-sm font-bold hover:bg-stone-100"
                  >
                    {l.hidden ? "Show listing" : "Hide listing"}
                  </button>
                </div>
              </article>
            ))}
          </div>
          {shown.length === 0 && <p className="py-8 text-center text-stone-500">No listings match.</p>}
          {shown.length > limit && (
            <button onClick={() => setLimit(limit + PAGE)} className="mx-auto mt-4 block rounded-lg border border-stone-400 px-5 py-2 text-sm font-bold hover:bg-stone-100">
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}
