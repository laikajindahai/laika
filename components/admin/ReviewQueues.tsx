"use client";

import Link from "next/link";
import { memo, useState } from "react";
import { manualRoute, widenRadius } from "@/lib/offers";
import { confirmTriage, dismissDuplicate, mergeCaseInto } from "@/lib/store";
import { SPECIES_LABEL } from "@/lib/triage";
import { effectiveLabel } from "@/lib/verify";
import type { Case, Org } from "@/lib/types";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import UrgencyChip from "@/components/UrgencyChip";
import { VerificationBadge } from "@/components/badges";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import VerifyButtons from "./VerifyButtons";

const LIST = "divide-y divide-line overflow-hidden rounded-md border border-line bg-surface";

function Heading({ title, count, note }: { title: string; count: number; note: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-base">
        {title}
        {count > 0 && <span className="tnum text-muted"> ({count})</span>}
      </h2>
      <p className="text-sm text-muted">{note}</p>
    </div>
  );
}

function offerSummary(c: Case, orgs: Org[]): string {
  const name = (id: string) => orgs.find((o) => o.id === id)?.name ?? id;
  return c.offers.length === 0
    ? "No offers were sent."
    : c.offers.map((o) => `${name(o.orgId)}: ${o.state}${o.reason ? ` (${o.reason})` : ""}`).join(" · ");
}

const CaseLink = ({ c, children }: { c: Case; children?: React.ReactNode }) => (
  <Link href={`/admin/case/${c.id}`} className="block min-h-11 min-w-0 flex-1 py-1 hover:underline">
    <span className="text-sm">
      {SPECIES_LABEL[c.species]} · {c.label}
    </span>
    <span className="text-sm text-muted"> · {c.landmark}</span>
    {children}
  </Link>
);

const UnacceptedRow = memo(function UnacceptedRow({ c, orgs }: { c: Case; orgs: Org[] }) {
  const [org, setOrg] = useState("");
  const [err, setErr] = useState("");
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <UrgencyChip urgency={c.urgency} />
        <CaseLink c={c} />
      </div>
      <p className="text-sm text-muted">{offerSummary(c, orgs)}</p>
      <p className="flex items-center gap-2">
        <ReportedAt at={c.createdAt} />
        <NewBadge at={c.createdAt} />
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Button
          onClick={() => {
            const r = widenRadius(c.id);
            setErr(r.ok ? "" : r.error);
          }}
        >
          Widen radius
        </Button>
        <Select aria-label="Route to organization" value={org} onChange={(e) => setOrg(e.target.value)} className="sm:w-auto sm:min-w-56">
          <option value="">Route to an organization</option>
          {orgs
            .filter((o) => o.verified)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
        </Select>
        <Button
          variant="primary"
          disabled={!org}
          onClick={() => {
            const r = manualRoute(c.id, org);
            setErr(r.ok ? "" : r.error);
          }}
        >
          Route
        </Button>
      </div>
      {err && (
        <p role="alert" className="text-xs">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-critical align-middle" />
          {err}
        </p>
      )}
    </li>
  );
});

// The four review queues. Every action here is a human decision (Tier 2): the AI only flags.
export default function ReviewQueues({
  orgs,
  unaccepted,
  review,
  confirm,
  duplicates,
}: {
  orgs: Org[];
  unaccepted: Case[];
  review: Case[];
  confirm: Case[];
  duplicates: Case[];
}) {
  return (
    <div className="flex flex-col gap-8">
      <section>
        <Heading title="Unaccepted" count={unaccepted.length} note="Rejected by every organization in range. Widen the radius or route a case by hand." />
        {unaccepted.length === 0 ? (
          <EmptyState title="Every case has an organization." />
        ) : (
          <ul className={LIST}>
            {unaccepted.map((c) => (
              <UnacceptedRow key={c.id} c={c} orgs={orgs} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <Heading
          title="Needs review"
          count={review.length + confirm.length}
          note="Suspicious reports wait here until you decide. Low-confidence triage needs a person to confirm it."
        />
        {review.length + confirm.length === 0 ? (
          <EmptyState title="Nothing to review." />
        ) : (
          <ul className={LIST}>
            {review.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <UrgencyChip urgency={c.urgency} />
                <CaseLink c={c}>
                  <span className="ml-2">
                    <NewBadge at={c.createdAt} />
                  </span>
                  <ReportedAt at={c.createdAt} className="tnum block text-xs text-muted" />
                </CaseLink>
                <VerificationBadge label={effectiveLabel(c)} />
                <VerifyButtons c={c} />
              </li>
            ))}
            {confirm.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <UrgencyChip urgency={c.urgency} />
                <CaseLink c={c}>
                  <span className="tnum text-sm text-muted"> · confidence {Math.round(c.confidence * 100)}%, below 75%</span>
                  <ReportedAt at={c.createdAt} className="tnum block text-xs text-muted" />
                </CaseLink>
                <Button variant="primary" onClick={() => confirmTriage(c.id)}>
                  Confirm triage
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <Heading title="Possible duplicates" count={duplicates.length} note="Reports within 20 m of an open case whose photo could not be compared." />
        {duplicates.length === 0 ? (
          <EmptyState title="No possible duplicates." />
        ) : (
          <ul className={LIST}>
            {duplicates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <CaseLink c={c}>
                  <span className="tnum text-sm text-muted">
                    {" "}
                    · possible duplicate of #{c.possibleDuplicateOf!.caseId} ({c.possibleDuplicateOf!.distanceM.toFixed(1)} m)
                  </span>
                </CaseLink>
                <Button variant="primary" onClick={() => mergeCaseInto(c.id, c.possibleDuplicateOf!.caseId)}>
                  Confirm merge
                </Button>
                <Button onClick={() => dismissDuplicate(c.id)}>Not a duplicate</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
