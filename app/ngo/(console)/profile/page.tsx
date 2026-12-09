"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { updateOrg } from "@/lib/store";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ORG_KIND_LABEL, type Org } from "@/lib/types";
import NgoGate from "@/components/ngo/NgoGate";
import { ListPageSkeleton } from "@/components/ngo/skeletons";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2 border-b border-line py-2.5 text-sm last:border-0 sm:grid-cols-[160px_minmax(0,1fr)]">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Profile({ org }: { org: Org }) {
  const [phone, setPhone] = useState<string | null>(null);
  const free = org.kennels.total - org.kennels.used;
  const unit = org.type === "ngo" ? "foster places" : "kennels";
  const setUsed = (used: number) =>
    updateOrg(org.id, { kennels: { total: org.kennels.total, used: Math.min(org.kennels.total, Math.max(0, used)) } });
  const canSave = phone !== null && phone.trim() !== org.phone && phone.trim().length >= 8;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
      <h1 className="text-2xl">Profile</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        {org.verified ? "Verified by the platform." : "Pending verification by the platform admin."}
      </p>

      <Card className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <SectionTitle>On duty</SectionTitle>
            <p className="text-sm text-muted">{org.onDuty === false ? "Off duty. No new offers reach you." : "New offers reach you."}</p>
          </div>
          <Switch on={org.onDuty !== false} label="On duty" onToggle={() => updateOrg(org.id, { onDuty: org.onDuty === false })} />
        </div>
      </Card>

      <Card className="mb-6">
        <SectionTitle className="mb-3">Capacity</SectionTitle>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>
            <span className="tnum text-2xl">{free}</span>
            <span className="tnum text-sm text-muted">
              {" "}
              of {org.kennels.total} {unit} free
            </span>
          </p>
          <div className="flex items-center gap-2">
            <span className="tnum text-sm text-muted">
              In use: {org.kennels.used}
            </span>
            <Button aria-label="One fewer in use" className="w-12 px-0" disabled={org.kennels.used <= 0} onClick={() => setUsed(org.kennels.used - 1)}>
              <Icon as={Minus} />
            </Button>
            <Button aria-label="One more in use" className="w-12 px-0" disabled={org.kennels.used >= org.kennels.total} onClick={() => setUsed(org.kennels.used + 1)}>
              <Icon as={Plus} />
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle className="mb-1">Organization</SectionTitle>
        <dl>
          <Row label="Name">{org.name}</Row>
          <Row label="Type">{ORG_KIND_LABEL[org.type]}</Row>
          {org.demoAccess && (
            <Row label="Account">
              <Badge dot={false}>{DEMO_ACCESS_LABEL}</Badge>
            </Row>
          )}
          <Row label="Registration no.">{org.registrationNumber}</Row>
          <Row label="Contact person">{org.contactPerson}</Row>
          <Row label="Phone">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!canSave) return;
                updateOrg(org.id, { phone: phone!.trim() });
                setPhone(null);
              }}
            >
              <Input aria-label="Contact phone" type="tel" value={phone ?? org.phone} onChange={(e) => setPhone(e.target.value)} />
              {canSave && (
                <Button type="submit" variant="primary">
                  Save
                </Button>
              )}
            </form>
          </Row>
          <Row label="Email">{org.email}</Row>
          <Row label="Address">{org.address}</Row>
          <Row label="Service area">{org.serviceArea}</Row>
          <Row label="Species handled">{org.species.join(", ")}</Row>
          <Row label="Open 24x7">{org.open24x7 ? "Yes" : "No"}</Row>
          {org.type !== "ngo" && <Row label="Emergency services">{org.emergency ? "Yes" : "No"}</Row>}
          <Row label="Location">
            <span className="tnum">
              {org.lat.toFixed(4)}, {org.lng.toFixed(4)}
            </span>
          </Row>
        </dl>
      </Card>
    </div>
  );
}

// This organization's own profile and capacity. Capacity used and the contact phone can be changed here.
export default function NgoProfilePage() {
  return <NgoGate fallback={<ListPageSkeleton />}>{({ org }) => <Profile org={org} />}</NgoGate>;
}
