"use client";

import { Bell, ClipboardList, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { volunteerSession } from "@/lib/session";
import { useVolunteer } from "@/lib/useVolunteer";
import BellMenu from "@/components/notifications/BellMenu";
import AppShell from "@/components/ui/AppShell";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import type { NavItem } from "@/components/ui/Sidebar";

const ITEMS: NavItem[] = [
  { href: "/volunteer", label: "My task", icon: ClipboardList, exact: true },
  { href: "/volunteer/notifications", label: "Notifications", icon: Bell },
];

// Shell for volunteers. It only links inside the volunteer area.
export default function VolunteerShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { me } = useVolunteer();
  async function logout() {
    await fetch("/api/volunteer/logout", { method: "POST" });
    volunteerSession.set(null);
    router.replace("/volunteer/login");
    router.refresh();
  }
  return (
    <AppShell
      brand="PawAlert"
      tag="Volunteer"
      home="/volunteer"
      items={ITEMS}
      title={me && <span className="truncate">{me.name}</span>}
      actions={
        <>
          <BellMenu audience="volunteer" />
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
