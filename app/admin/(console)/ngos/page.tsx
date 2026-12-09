"use client";

import { memo, useState } from "react";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ngoStats } from "@/lib/ngoStats";
import { setOrgVerified, useStore } from "@/lib/store";
import { ORG_KIND_LABEL, ORG_KINDS, type Org, type OrgKind } from "@/lib/types";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import Skeleton from "@/components/ui/Skeleton";
import Switch from "@/components/ui/Switch";

type Data = NonNullable<ReturnType<typeof useStore>>;

const OrgRow = memo(function OrgRow({ o, data }: { o: Org; data: Data }) {
  const s = ngoStats(data, o.id);
  const vols = data.volunteers.filter((v) => v.orgId === o.id && v.approval !== "pending");
  const waiting = data.volunteers.filter((v) => v.orgId === o.id && v.approval === "pending").length;
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-line bg-surface p-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {o.name}
          <Badge dot={false}>{ORG_KIND_LABEL[o.type]}</Badge>
          {o.demoAccess && <Badge dot={false}>{DEMO_ACCESS_LABEL}</Badge>}
        </p>
        <p className="text-sm text-muted">
          {o.serviceArea} · Reg. {o.registrationNumber}
        </p>
        <p className="tnum text-sm text-muted">
          {o.contactPerson} · {o.phone} · {o.email}
        </p>
        <p className="tnum mt-1 text-xs text-muted">
          {vols.length} volunteers ({vols.filter((v) => v.onShift).length} on shift
          {waiting > 0 ? `, ${waiting} waiting for approval` : ""}) · {o.kennels.total - o.kennels.used}/{o.kennels.total}{" "}
          {o.type === "ngo" ? "foster places" : "kennels"} free · {s.received} offers, {s.accepted} accepted, {s.rescued} rescued
        </p>
        <p className="mt-2">
          <Badge tone={o.verified ? "success" : "high"}>{o.verified ? "Verified" : "Pending verification"}</Badge>
        </p>
      </div>
      <div className="flex items-center gap-1 text-sm">
        <span aria-hidden>Verify</span>
        <Switch on={o.verified} label={`Verify ${o.name}`} onToggle={() => setOrgVerified(o.id, !o.verified)} />
      </div>
    </li>
  );
});

// Organization registrations: hospitals, veterinarians and NGOs. New organizations stay "Pending
// verification" and receive no offers until an admin approves them with the Verify toggle.
export default function AdminOrganizationsPage() {
  const data = useStore();
  const [kind, setKind] = useState<OrgKind | "all">("all");

  const orgs = data
    ? [...data.orgs]
        .filter((o) => kind === "all" || o.type === kind)
        .sort((a, b) => Number(a.verified) - Number(b.verified) || a.name.localeCompare(b.name))
    : [];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl">Organizations</h1>
        <Select aria-label="Filter by type" className="sm:w-auto" value={kind} onChange={(e) => setKind(e.target.value as OrgKind | "all")}>
          <option value="all">All types</option>
          {ORG_KINDS.map((k) => (
            <option key={k} value={k}>
              {ORG_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-sm text-muted">Verification approves an organization for offers. Pending organizations are not offered any cases.</p>

      {!data ? (
        <div role="status" aria-label="Loading" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : orgs.length === 0 ? (
        <EmptyState title={data.orgs.length === 0 ? "No organizations have registered yet." : "No organizations match."} />
      ) : (
        <ul className="flex flex-col gap-3">
          {orgs.map((o) => (
            <OrgRow key={o.id} o={o} data={data} />
          ))}
        </ul>
      )}
    </div>
  );
}
