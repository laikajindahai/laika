"use client";

import { memo, useMemo, useState } from "react";
import { LISTING_TYPE_LABEL, listingTel, nearestForCase, useListings } from "@/lib/hospitals";
import { logReferral } from "@/lib/store";
import type { Case } from "@/lib/types";
import Badge from "@/components/ui/Badge";
import Button, { LinkButton } from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";

// Admin only: the five nearest directory listings with a phone number. Calling one is logged on the
// case timeline. It does not change the case status, and the listings never receive offers.
function ReferByPhone({ c }: { c: Case }) {
  const listings = useListings();
  const near = useMemo(() => nearestForCase(listings, c.lat, c.lng, c.species), [listings, c.lat, c.lng, c.species]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState("");

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Directory listings, not partners. They are unverified and never get offers.</p>
      {near.length === 0 ? (
        <EmptyState
          title={
            listings.length === 0
              ? "No listings imported yet. Use Import hospitals on the Contacts page."
              : "No listing with a phone number is near this case."
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {near.map((l) => (
            <li key={l.id} className="rounded-md border border-line bg-surface p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight">{l.name}</p>
                  <p className="tnum text-xs text-muted">
                    {LISTING_TYPE_LABEL[l.type]} · {l.km.toFixed(1)} km · {l.area ?? "Area not listed"}
                  </p>
                  <p className="tnum mt-1 text-sm">{l.primaryPhone}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge dot={false}>Unverified listing</Badge>
                    {l.speciesHandled.length === 0 && <Badge dot={false}>Species not listed</Badge>}
                  </div>
                </div>
                <LinkButton href={listingTel(l.primaryPhone as string)} variant="primary">
                  Call
                </LinkButton>
              </div>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = (notes[l.id] ?? "").trim();
                  if (!n) return;
                  logReferral(c.id, l.name, n);
                  setNotes({ ...notes, [l.id]: "" });
                  setSaved(l.id);
                }}
              >
                <Input
                  aria-label={`Internal note for ${l.name}`}
                  value={notes[l.id] ?? ""}
                  onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })}
                  placeholder="Internal note (optional)"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" disabled={!(notes[l.id] ?? "").trim()}>
                  Save note
                </Button>
              </form>
              {saved === l.id && (
                <p role="status" className="mt-1 text-xs text-muted">
                  Note saved to the timeline.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default memo(ReferByPhone);
