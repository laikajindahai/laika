"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Phone, Search } from "lucide-react";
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
import BackButton from "@/components/ui/BackButton";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import { Input } from "@/components/ui/Field";
import { SectionTitle } from "@/components/ui/Card";

// Read-only directory for citizens: tap to call. It shows the imported public listings. A listing that an
// organization has claimed (the Supertails demo) appears once, with a small "Demo access" label.
const PAGE = 30;

export default function HelpPage() {
  const data = useStore();
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [msg, setMsg] = useState("");
  const listings = useListings();
  const [lType, setLType] = useState<ListingType | "all">("all");
  const [only24, setOnly24] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [finding, setFinding] = useState(false);
  const [debounced, setDebounced] = useState("");

  // Search waits 150 ms after the last keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(query);
      setLimit(PAGE);
    }, 150);
    return () => clearTimeout(t);
  }, [query]);
  function locate() {
    if (!navigator.geolocation) {
      setMsg("Location is not available on this phone.");
      return;
    }
    setMsg("");
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere({ lat: p.coords.latitude, lng: p.coords.longitude });
        setFinding(false);
      },
      () => {
        setFinding(false);
        setMsg("Could not get your location.");
      },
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
    const q = debounced.trim().toLowerCase();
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
  }, [visible, lType, only24, debounced, here]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 pb-safe">
      <BackButton fallback="/" label="Home" />
      <header>
        <h1 className="text-2xl font-medium">Find help nearby</h1>
        <p className="mt-1 text-sm text-muted">Tap a card to call.</p>
      </header>

      {helplines.length > 0 && (
        <section aria-label="Citywide helplines" className="flex flex-col gap-2">
          <SectionTitle>Citywide helplines</SectionTitle>
          {helplines.map((l) => (
            <CallCard key={l.id} href={listingTel(l.primaryPhone as string)} title={l.name} phone={l.primaryPhone as string} />
          ))}
        </section>
      )}

      <div className="flex items-center justify-between gap-3">
        {here ? (
          <p className="text-sm text-muted">Nearest first.</p>
        ) : (
          <Button variant="secondary" onClick={locate} loading={finding} icon={finding ? undefined : <Icon as={MapPin} />}>
            Show nearest first
          </Button>
        )}
        {msg && (
          <p role="alert" className="text-sm text-fg">
            {msg}
          </p>
        )}
      </div>

      <section className="flex flex-col gap-3" aria-label="Vets and rescue places">
        <SectionTitle>Vets and rescue places</SectionTitle>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <Icon as={Search} />
          </span>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or area"
            aria-label="Search by name or area"
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(["all", ...LISTING_TYPES.filter((t) => t !== "helpline")] as const).map((t) => (
            <Chip
              key={t}
              selected={lType === t}
              onClick={() => {
                setLType(t);
                setLimit(PAGE);
              }}
            >
              {t === "all" ? "All" : LISTING_TYPE_LABEL[t]}
            </Chip>
          ))}
          <Chip
            selected={only24}
            onClick={() => {
              setOnly24(!only24);
              setLimit(PAGE);
            }}
          >
            Open 24x7
          </Chip>
        </div>

        {places.slice(0, limit).map(({ l, km }) => (
          <ListingCard key={l.id} l={l} km={km} demo={demoIds.has(l.id)} />
        ))}
        {places.length === 0 && <EmptyState title={visible.length === 0 ? "No listings yet." : "Nothing matches. Try another filter."} />}
        {places.length > limit && (
          <Button onClick={() => setLimit(limit + PAGE)} block>
            Show more
            <span className="tnum text-muted">({places.length - limit} left)</span>
          </Button>
        )}
        <p className="text-xs text-muted">
          {here ? "Nearest first." : "Best match first."} Listings come from public sources and are not verified. They are not partners of this app.
        </p>
      </section>
      <p className="pb-4 text-center text-xs text-muted">Demo numbers, not real phones.</p>
    </main>
  );
}

function CallCard({ href, title, phone, children }: { href: string; title: string; phone: string; children?: React.ReactNode }) {
  return (
    <a
      href={href}
      className="flex min-h-16 items-center justify-between gap-3 rounded-md border border-line-strong bg-surface p-4 transition-colors duration-150 hover:border-muted"
    >
      <span className="min-w-0">
        <span className="block text-base font-medium leading-tight">{title}</span>
        {children}
        <span className="tnum block text-sm text-muted">{phone}</span>
      </span>
      <span className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-md bg-yellow px-4 text-sm font-medium text-black">
        <Icon as={Phone} />
        Call
      </span>
    </a>
  );
}

function ListingCard({ l, km, demo }: { l: Listing; km: number | null; demo?: boolean }) {
  const phone = l.primaryPhone as string;
  return (
    <CallCard href={listingTel(phone)} title={l.name} phone={phone}>
      <span className="tnum block text-sm text-muted">
        {LISTING_TYPE_LABEL[l.type]}
        {hasPin(l) && km !== null ? ` · ${km.toFixed(1)} km` : ""}
        {l.area ? ` · ${l.area}` : ""}
      </span>
      <span className="block text-sm text-muted">
        {l.open24x7 ? "Open 24x7 (confirmed)" : l.open24x7Claimed ? "24x7 claimed (unverified)" : (l.hours ?? "Hours not listed")}
        {l.emergency ? " · Emergency care listed" : ""}
      </span>
      {l.ambulanceMentioned && <span className="block text-sm text-muted">Ambulance mentioned (unverified)</span>}
      <span className="block text-sm text-muted">{l.speciesHandled.length > 0 ? l.speciesHandled.join(", ") : "Species not listed"}</span>
      {demo && <span className="block text-xs text-muted">Demo access</span>}
      <span className="tnum block text-xs text-muted">Unverified listing · last checked {formatCheckedDate(l.dateChecked)}</span>
    </CallCard>
  );
}
