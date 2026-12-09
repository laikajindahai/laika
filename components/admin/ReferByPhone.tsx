"use client";

import { useMemo, useState } from "react";
import { LISTING_TYPE_LABEL, listingTel, nearestForCase, useListings } from "@/lib/hospitals";
import { logReferral } from "@/lib/store";
import type { Case } from "@/lib/types";

// Admin only: the five nearest directory listings with a phone number. Calling one is logged on the
// case timeline. It does not change the case status, and the listings never receive offers.
export default function ReferByPhone({ c }: { c: Case }) {
  const listings = useListings();
  const near = useMemo(() => nearestForCase(listings, c.lat, c.lng, c.species), [listings, c.lat, c.lng, c.species]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");

  return (
    <section className="rounded-lg border border-stone-300 bg-white p-4">
      <h2 className="mb-1 text-xs font-extrabold uppercase tracking-wide text-stone-600">Refer by phone</h2>
      <p className="mb-2 text-xs text-stone-500">
        Directory listings, not partners. They are unverified and never get offers.
      </p>
      {near.length === 0 ? (
        <p className="text-sm text-stone-600">
          {listings.length === 0
            ? "No listings imported yet. Use Import hospitals on the Contacts page."
            : "No listing with a phone number is near this case."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {near.map((l) => (
            <li key={l.id} className="rounded-md border border-stone-200 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold leading-tight">{l.name}</p>
                  <p className="text-xs text-stone-600">
                    {LISTING_TYPE_LABEL[l.type]} · {l.km.toFixed(1)} km · {l.area ?? "Area not listed"}
                  </p>
                  <p className="font-mono text-sm">{l.primaryPhone}</p>
                  <p className="text-[11px] text-stone-500">
                    Unverified listing{l.speciesHandled.length === 0 ? " · Species not listed" : ""}
                  </p>
                </div>
                <a
                  href={listingTel(l.primaryPhone as string)}
                  onClick={() => logReferral(c.id, l.name)}
                  className="shrink-0 rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white"
                >
                  Call
                </a>
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  aria-label={`Internal note for ${l.name}`}
                  value={notes[l.id] ?? ""}
                  onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })}
                  placeholder="Internal note (optional)"
                  className="min-w-0 flex-1 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
                />
                <button
                  onClick={() => {
                    const n = (notes[l.id] ?? "").trim();
                    if (!n) return;
                    logReferral(c.id, l.name, n);
                    setNotes({ ...notes, [l.id]: "" });
                    setSaved(l.id);
                  }}
                  className="rounded-md border border-stone-400 px-3 py-1.5 text-sm font-bold hover:bg-stone-100"
                >
                  Save note
                </button>
              </div>
              {saved === l.id && <p className="mt-1 text-xs font-semibold text-emerald-800">Note saved to the timeline.</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
