"use client";

import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { useState } from "react";
import { acceptOffer, passOffer, rejectOffer } from "@/lib/offers";
import { kmBetween } from "@/lib/store";
import { effectiveLabel } from "@/lib/verify";
import { SPECIES_EMOJI } from "@/lib/triage";
import type { Case, Org } from "@/lib/types";
import { VerificationBadge } from "@/components/badges";
import Countdown from "@/components/Countdown";
import UrgencyChip from "@/components/UrgencyChip";

export const REJECT_REASONS = [
  "No volunteer free right now",
  "Too far for us",
  "Not equipped for this animal",
  "Kennels are full",
  "Other",
];

// An incoming offer: Accept, Reject with a reason, or Pass to a partner NGO. The countdown is how
// long this NGO has before the offer moves on to the next one.
export default function OfferCard({ c, org, orgs }: { c: Case; org: Org; orgs: Org[] }) {
  const offer = c.offers.find((o) => o.orgId === org.id && o.state === "pending");
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [partner, setPartner] = useState("");
  const [err, setErr] = useState("");
  if (!offer) return null;

  const partners = orgs
    .filter((o) => o.verified && o.id !== org.id && !c.offers.some((x) => x.orgId === o.id))
    .map((o) => ({ o, km: c.lat !== undefined && c.lng !== undefined ? kmBetween(c.lat, c.lng, o.lat, o.lng) : null }))
    .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));

  const rivals = c.offers.filter((o) => o.state === "pending" && o.orgId !== org.id).length;
  const show = (r: { ok: boolean } & { error?: string }) => setErr(r.ok ? "" : (r.error ?? "That did not work."));

  return (
    <article className="rounded-xl border-2 border-amber-400 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <h3 className="font-extrabold">
            {SPECIES_EMOJI[c.species]} {c.label}
          </h3>
          <VerificationBadge label={effectiveLabel(c)} />
        </div>
        <p className="text-sm">
          Answer in <Countdown until={offer.expiresAt} />
        </p>
      </div>

      <p className="mt-2 text-sm text-stone-800">{c.summary}</p>
      <p className="mt-1 flex items-center gap-2"><ReportedAt at={c.createdAt} /><NewBadge at={c.createdAt} /></p>
      <p className="mt-1 text-sm text-stone-600">
        {c.landmark}
        {offer.distanceKm !== undefined ? ` · ${offer.distanceKm} km from you` : ""}
        {rivals > 0 ? ` · also offered to ${rivals} other organization${rivals === 1 ? "" : "s"}, first to accept wins` : ""}
        {offer.passedFrom ? " · passed to you by a partner" : ""}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          onClick={() => show(acceptOffer(c.id, org.id))}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 font-bold text-white"
        >
          Accept
        </button>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Reason for rejecting"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-2 py-2 text-sm"
          >
            {REJECT_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <button
            onClick={() => show(rejectOffer(c.id, org.id, reason))}
            className="rounded-lg border border-red-700 bg-white px-4 py-2 text-sm font-bold text-red-800"
          >
            Reject
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Partner organization"
            value={partner}
            onChange={(e) => setPartner(e.target.value)}
            className="max-w-56 rounded-lg border border-stone-300 bg-white px-2 py-2 text-sm"
          >
            <option value="">Partner organization…</option>
            {partners.map(({ o, km }) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {km !== null ? ` (${km} km)` : ""}
              </option>
            ))}
          </select>
          <button
            onClick={() => show(passOffer(c.id, org.id, partner))}
            disabled={!partner}
            className="rounded-lg border border-stone-500 bg-white px-4 py-2 text-sm font-bold disabled:opacity-40"
          >
            Pass to partner
          </button>
        </div>
      </div>
      {err && <p className="mt-2 text-sm font-semibold text-red-700">{err}</p>}
    </article>
  );
}
