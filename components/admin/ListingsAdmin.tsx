"use client";

import { memo, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import DemoBadge from "@/components/DemoBadge";
import MapBoundary from "@/components/maps/MapBoundary";
import Badge from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { cn } from "@/components/ui/cn";
import {
  importListings,
  LISTING_TYPE_LABEL,
  LISTING_TYPES,
  listingTel,
  setListingHidden,
  useListings,
  type ImportResult,
  type Listing,
  type ListingType,
} from "@/lib/hospitals";

const ListingsMap = dynamic(() => import("@/components/maps/ListingsMap"), {
  ssr: false,
  loading: () => <div className="h-56 w-full rounded-md bg-raised" />,
});

const PAGE = 30;

function CopyNumber({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // clipboard blocked: the number is still on screen
        }
      }}
    >
      {done ? "Copied" : "Copy number"}
    </Button>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-12 items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-[#EDEDED]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

const ListingCard = memo(function ListingCard({ l }: { l: Listing }) {
  return (
    <article className={cn("flex flex-col gap-2 rounded-md border border-line bg-surface p-4", l.hidden && "opacity-60")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium leading-tight">{l.name}</h3>
          <p className="text-sm text-muted">
            {l.citywide ? "Citywide" : (l.area ?? "Area not listed")}
            {l.pincode ? ` · ${l.pincode}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge dot={false}>{LISTING_TYPE_LABEL[l.type]}</Badge>
          <Badge tone="watch">Unverified listing</Badge>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {l.primaryPhone ? <span className="tnum">{l.phones.join(" · ")}</span> : <span className="text-muted">Phone not listed</span>}
        {l.open24x7 && <Badge tone="success">Open 24x7 (confirmed)</Badge>}
        {l.open24x7Claimed && <Badge dot={false}>24x7 claimed (unverified)</Badge>}
        {l.sameNameAsAnother && <Badge dot={false}>Same name as another listing</Badge>}
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        {l.primaryPhone && (
          <>
            <LinkButton href={listingTel(l.primaryPhone)} variant="primary">
              Call
            </LinkButton>
            <CopyNumber text={l.primaryPhone} />
          </>
        )}
        <Button onClick={() => setListingHidden(l.id, !l.hidden)}>{l.hidden ? "Show listing" : "Hide listing"}</Button>
      </div>
    </article>
  );
});

// Directory listings imported from public sources. Unverified, not onboarded, never offered cases.
export default function ListingsAdmin() {
  const listings = useListings();
  const [type, setType] = useState<ListingType | "all">("all");
  const [zone, setZone] = useState("all");
  const [only24, setOnly24] = useState(false);
  const [hasPhone, setHasPhone] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // The search runs 150 ms after the last keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(text);
      setLimit(PAGE);
    }, 150);
    return () => clearTimeout(t);
  }, [text]);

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
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      setResult(await importListings());
    } catch {
      setErr("Could not load data/hospitals.json.");
    }
    setBusy(false);
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl">Contacts</h1>
          <DemoBadge note="Admin only" />
        </div>
        <Button onClick={runImport} loading={busy}>
          {busy ? "Importing" : "Import hospitals"}
        </Button>
      </div>
      <p className="text-sm text-muted">Listings come from public sources, are unverified, and these places are not onboarded partners.</p>
      {result && (
        <p role="status" className="tnum rounded-md border border-line bg-surface px-3 py-2 text-sm">
          Imported {result.imported}, updated {result.updated}, skipped {result.skipped} (already up to date).
        </p>
      )}
      {err && (
        <p role="alert" className="text-sm">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-critical align-middle" />
          {err}
        </p>
      )}

      {listings.length === 0 ? (
        <EmptyState
          title="No listings yet. Import hospitals to load them."
          action={
            <Button variant="primary" onClick={runImport} loading={busy}>
              Import hospitals
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Select
              aria-label="Listing type"
              className="sm:w-auto"
              value={type}
              onChange={(e) => (setType(e.target.value as ListingType | "all"), setLimit(PAGE))}
            >
              <option value="all">All types</option>
              {LISTING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LISTING_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
            <Select aria-label="Zone" className="sm:w-auto" value={zone} onChange={(e) => (setZone(e.target.value), setLimit(PAGE))}>
              <option value="all">All zones</option>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Select>
            <Input
              type="search"
              aria-label="Search listings"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search name, area or pincode"
              className="min-w-56 flex-1"
            />
            <Check checked={only24} onChange={(v) => (setOnly24(v), setLimit(PAGE))}>
              Open 24x7 (confirmed)
            </Check>
            <Check checked={hasPhone} onChange={(v) => (setHasPhone(v), setLimit(PAGE))}>
              Has phone
            </Check>
            <Check checked={showHidden} onChange={(v) => (setShowHidden(v), setLimit(PAGE))}>
              Show hidden
            </Check>
          </div>

          <div>
            <MapBoundary className="h-56 w-full">
              <ListingsMap listings={mapped} />
            </MapBoundary>
            <p className="tnum mt-1 text-xs text-muted">{mapped.filter((l) => !l.citywide).length} pins. Citywide listings have no pin.</p>
          </div>

          <p className="tnum text-sm text-muted">
            Showing {Math.min(limit, shown.length)} of {shown.length}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {shown.slice(0, limit).map((l) => (
              <ListingCard key={l.id} l={l} />
            ))}
          </div>
          {shown.length === 0 && <EmptyState title="No listings match." />}
          {shown.length > limit && (
            <Button className="mx-auto" onClick={() => setLimit(limit + PAGE)}>
              Show more
            </Button>
          )}
        </>
      )}
    </section>
  );
}
