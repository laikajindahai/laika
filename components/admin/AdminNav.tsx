"use client";

import { ClipboardCheck, Building2, LayoutDashboard, List, LogOut, Phone, Settings } from "lucide-react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { adminSession } from "@/lib/session";
import { useStore } from "@/lib/store";
import BellMenu from "@/components/notifications/BellMenu";
import AppShell from "@/components/ui/AppShell";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import type { NavItem } from "@/components/ui/Sidebar";
import { reviewQueues } from "./queues";

const ITEMS: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/cases", label: "Cases", icon: List },
  { href: "/admin/review", label: "Review", icon: ClipboardCheck },
  { href: "/admin/ngos", label: "Organizations", icon: Building2 },
  { href: "/admin/contacts", label: "Contacts", icon: Phone },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

// Shell for the platform admin. It only links inside the admin area. The Review item carries the
// number of cases waiting for a person.
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const data = useStore();
  const [leaving, setLeaving] = useState(false);
  const waiting = useMemo(() => {
    if (!data) return 0;
    const q = reviewQueues(data.cases);
    return q.unaccepted.length + q.review.length + q.confirm.length + q.duplicates.length;
  }, [data]);
  const items = useMemo(() => ITEMS.map((i) => (i.href === "/admin/review" && waiting > 0 ? { ...i, badge: waiting } : i)), [waiting]);

  async function logout() {
    if (leaving) return;
    setLeaving(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // the session is cleared on this device either way
    }
    adminSession.set(null);
    router.replace("/admin/login");
    router.refresh();
  }
  return (
    <AppShell
      brand="PawAlert"
      tag="Admin"
      home="/admin"
      items={items}
      title={<span className="text-muted">Platform admin</span>}
      actions={
        <>
          <BellMenu audience="admin" />
          <Button variant="ghost" onClick={logout} loading={leaving} icon={<Icon as={LogOut} />}>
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
