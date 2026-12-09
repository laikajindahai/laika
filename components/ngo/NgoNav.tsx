"use client";

import { HandHelping, ListChecks, LogOut, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { updateOrg } from "@/lib/store";
import { ngoSession } from "@/lib/session";
import { ORG_KIND_LABEL } from "@/lib/types";
import { useNgo } from "@/lib/useNgo";
import BellMenu from "@/components/notifications/BellMenu";
import AppShell from "@/components/ui/AppShell";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Switch from "@/components/ui/Switch";
import type { NavItem } from "@/components/ui/Sidebar";

const ITEMS: NavItem[] = [
  { href: "/ngo", label: "Offers", icon: HandHelping, exact: true },
  { href: "/ngo?tab=active", label: "Active cases", icon: ListChecks, exact: true },
  { href: "/ngo/volunteers", label: "Volunteers", icon: Users },
  { href: "/ngo/profile", label: "Profile", icon: UserRound },
];

// Shell for organizations (hospitals, veterinarians and NGOs). It only links inside this area.
export default function NgoShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { org } = useNgo();
  async function logout() {
    await fetch("/api/ngo/logout", { method: "POST" });
    ngoSession.set(null);
    router.replace("/ngo/login");
    router.refresh();
  }
  return (
    <AppShell
      brand="PawAlert"
      tag="Organization"
      home="/ngo"
      items={ITEMS}
      title={
        org && (
          <>
            <span className="w-full truncate sm:w-auto">{org.name}</span>
            <Badge dot={false}>{ORG_KIND_LABEL[org.type]}</Badge>
            {org.test && <Badge dot={false}>Test</Badge>}
            {org.demoAccess && <Badge dot={false}>{DEMO_ACCESS_LABEL}</Badge>}
            {!org.verified && <Badge tone="high">Pending verification</Badge>}
          </>
        )
      }
      actions={
        <>
          {org && (
            <span className="flex items-center text-xs text-muted">
              <span className="hidden sm:inline" aria-hidden>
                {org.onDuty === false ? "Off duty" : "On duty"}
              </span>
              <Switch on={org.onDuty !== false} label="On duty" onToggle={() => updateOrg(org.id, { onDuty: org.onDuty === false })} />
            </span>
          )}
          <BellMenu audience="ngo" />
          <Button variant="ghost" onClick={logout} icon={<Icon as={LogOut} />}>
            <span className="hidden sm:inline">Log out</span>
            <span className="sr-only sm:hidden">Log out</span>
          </Button>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
