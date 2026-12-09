"use client";

import { useRouter } from "next/navigation";
import { adminSession } from "@/lib/session";
import BellMenu from "@/components/notifications/BellMenu";
import NavBar from "@/components/NavBar";

// Navigation for the platform admin. It only links inside the admin area.
export default function AdminNav() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    adminSession.set(null);
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <NavBar
      brand="PawAlert"
      tag="Admin"
      home="/admin"
      links={[
        { href: "/admin", label: "Overview", exact: true },
        { href: "/admin/ngos", label: "Organizations" },
        { href: "/admin/contacts", label: "Contacts" },
        { href: "/admin/settings", label: "Matching" },
        { href: "/admin/analytics", label: "Analytics" },
        { href: "/admin/notifications", label: "Notifications" },
      ]}
    >
      <BellMenu audience="admin" />
      <span className="text-sm font-semibold text-stone-700">Platform admin</span>
      <button
        onClick={logout}
        className="rounded-md border border-stone-400 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100"
      >
        Log out
      </button>
    </NavBar>
  );
}
