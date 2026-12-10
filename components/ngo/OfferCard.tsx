"use client";

import { memo, useEffect, useState } from "react";
import { markOfferSeen } from "@/lib/autoDispatch";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { acceptOffer, passOffer, rejectOffer } from "@/lib/offers";
import { kmBetween } from "@/lib/store";
import { effectiveLabel } from "@/lib/verify";
import type { Case, Org } from "@/lib/types";
import { VerificationBadge } from "@/components/badges";
import Countdown from "@/components/Countdown";
import UrgencyChip from "@/components/UrgencyChip";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { Select } from "@/components/ui/Field";
import Modal from "@/components/ui/Modal";

export const REJECT_REASONS = [
  "No volunteer free right now",
  "Too far for us",
  "Not equipped for this animal",
  "Kennels are full",
  "Other",
];

type Result = { ok: boolean } & { error?: string };

// An incoming offer: Accept, Decline with a reason, or Pass to a partner NGO. The countdown is how
// long this NGO has before the offer moves on to the next one.
function OfferCard({ c, org, orgs }: { c: Case; org: Org; orgs: Org[] }) {
  const offer = c.offers.find((o) => o.orgId === org.id && o.state === "pending");
  const [mode, setMode] = useState<"decline" | "pass" | null>(null);
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [partner, setPartner] = useState("");
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const unseen = offer !== undefined && !offer.seenAt;
  useEffect(() => {
    if (unseen) markOfferSeen(c.id, org.id);
  }, [unseen, c.id, org.id]);
  if (!offer) {
    // Cancelled because another organization accepted: shown muted, no actions.
    const lost = [...c.offers].reverse().find((o) => o.orgId === org.id && o.state === "cancelled");
    if (!lost || !c.acceptedByOrgId || c.acceptedByOrgId === org.id) return null;
    return (
      <Card className="opacity-70">
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <h3 className="text-base font-medium">{c.label}</h3>
          <Badge>Taken</Badge>
        </div>
        <p className="mt-2 text-sm text-muted">Another organization accepted this case. No action needed.</p>
        <p className="mt-1 text-xs text-muted">{c.landmark}</p>
      </Card>
    );
  }

  const partners = orgs
    .filter((o) => o.verified && o.id !== org.id && !c.offers.some((x) => x.orgId === o.id))
    .map((o) => ({ o, km: c.lat !== undefined && c.lng !== undefined ? kmBetween(c.lat, c.lng, o.lat, o.lng) : null }))
    .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));

  const rivals = c.offers.filter((o) => o.state === "pending" && o.orgId !== org.id).length;

  // The store call is synchronous. After a success the card is locked so a second tap cannot fire.
  async function run(pr: Result | Promise<Result>) {
    const r = await pr;
    if (r.ok) {
      setSent(true);
      setErr("");
      setMode(null);
    } else {
      setErr(r.error ?? "That did not work.");
      setMode(null);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <UrgencyChip urgency={c.urgency} />
          <h3 className="text-base font-medium">{c.label}</h3>
          {offer.rank !== undefined && <Badge dot={false}>Rank {offer.rank}</Badge>}
          <VerificationBadge label={effectiveLabel(c)} />
          <NewBadge at={c.createdAt} />
        </div>
        <p className="text-sm text-muted">
          Answer in <Countdown until={offer.expiresAt} />
        </p>
      </div>

      <p className="mt-3 text-sm">{c.summary}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-muted">
        <ReportedAt at={c.createdAt} />
        {offer.distanceKm !== undefined && <span className="tnum">{offer.distanceKm} km from you</span>}
        <span>{c.landmark}</span>
      </p>
      {(rivals > 0 || offer.passedFrom) && (
        <p className="mt-1 text-xs text-muted">
          {rivals > 0 ? `Also offered to ${rivals} other organization${rivals === 1 ? "" : "s"}. First to accept wins.` : ""}
          {offer.passedFrom ? " Passed to you by a partner." : ""}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" disabled={sent} onClick={() => run(acceptOffer(c.id, org.id))}>
          Accept
        </Button>
        <Button disabled={sent} onClick={() => setMode("decline")}>
          Decline
        </Button>
        <Button variant="ghost" disabled={sent} onClick={() => setMode("pass")}>
          Pass to partner
        </Button>
      </div>
      {err && (
        <p role="alert" className="mt-2 text-sm">
          {err}
        </p>
      )}

      <Modal open={mode === "decline"} onClose={() => setMode(null)} title="Decline this offer">
        <label htmlFor={`reason-${c.id}`} className="mb-1.5 block text-sm font-medium">
          Reason
        </label>
        <Select id={`reason-${c.id}`} value={reason} onChange={(e) => setReason(e.target.value)}>
          {REJECT_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setMode(null)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={sent} onClick={() => run(rejectOffer(c.id, org.id, reason))}>
            Decline
          </Button>
        </div>
      </Modal>

      <Modal open={mode === "pass"} onClose={() => setMode(null)} title="Pass to a partner">
        <label htmlFor={`partner-${c.id}`} className="mb-1.5 block text-sm font-medium">
          Partner organization
        </label>
        <Select id={`partner-${c.id}`} value={partner} onChange={(e) => setPartner(e.target.value)}>
          <option value="">Choose one</option>
          {partners.map(({ o, km }) => (
            <option key={o.id} value={o.id}>
              {o.name}
              {km !== null ? ` (${km} km)` : ""}
            </option>
          ))}
        </Select>
        {partners.length === 0 && <p className="mt-2 text-xs text-muted">No partner organizations are available for this case.</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setMode(null)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!partner || sent} onClick={() => run(passOffer(c.id, org.id, partner))}>
            Pass
          </Button>
        </div>
      </Modal>
    </Card>
  );
}

export default memo(OfferCard);
