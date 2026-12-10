"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Phone } from "lucide-react";
import { LISTING_TYPE_LABEL, NEARBY_KM, listingTel, useListings, withinRadius } from "@/lib/hospitals";
import Card, { SectionTitle } from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";

const FIRST = 6;

// Citizen tracking page: every listed organization within 5 km of where the animal was reported, nearest
// first, tap to call. Public directory data only (names, types, public phone numbers, distance).
export default function NearbyContacts({ lat, lng }: { lat?: number; lng?: number }) {
  const listings = useListings();
  const near = useMemo(() => withinRadius(listings, lat, lng), [listings, lat, lng]);
  const [all, setAll] = useState(false);
  const shown = all ? near : near.slice(0, FIRST);

  return (
    <Card>
      <SectionTitle>Help within {NEARBY_KM} km</SectionTitle>
      {lat === undefined || lng === undefined ? (
        <p className="mt-1 text-sm text-muted">
          This report has no map location, so we cannot sort by distance.{" "}
          <Link href="/help" className="underline">
            See all contacts
          </Link>
          .
        </p>
      ) : listings.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Loading contacts...</p>
      ) : near.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          No listed organization within {NEARBY_KM} km.{" "}
          <Link href="/help" className="underline">
            See all contacts
          </Link>
          .
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {near.length} {near.length === 1 ? "place" : "places"} near where you reported, nearest first.
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {shown.map((l) => (
              <li key={l.id}>
                <a
                  href={listingTel(l.primaryPhone as string)}
                  className="flex min-h-16 items-center justify-between gap-3 rounded-md border border-line-strong bg-surface p-3 transition-colors duration-150 hover:border-muted"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-tight">{l.name}</span>
                    <span className="tnum block text-xs text-muted">
                      {LISTING_TYPE_LABEL[l.type]} · {l.km.toFixed(1)} km{l.open24x7 ? " · 24x7" : ""}
                    </span>
                    <span className="tnum block text-xs text-muted">{l.primaryPhone}</span>
                  </span>
                  <span className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-md bg-yellow px-4 text-sm font-medium text-black">
                    <Icon as={Phone} />
                    Call
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {near.length > FIRST && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-12 text-sm text-muted underline hover:text-fg">
              {all ? "Show fewer" : `Show all ${near.length}`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
