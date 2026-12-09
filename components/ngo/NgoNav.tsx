"use client";

import { useRouter } from "next/navigation";
import { DEMO_ACCESS_LABEL } from "@/lib/demoLogins";
import { ngoSession } from "@/lib/session";
import { useNgo } from "@/lib/useNgo";
import BellMenu from "@/components/notifications/BellMenu";
import NavBar from "@/components/NavBar";

// Navigation for organizations (hospitals, veterinarians and NGOs). It only links inside this area.
export default function NgoNav() {
  const router = useRouter();
  const { org } = useNgo();

  async function logout() {
    await fetch("/api/ngo/logout", { method: "POST" });
    ngoSession.set(null);
    router.replace("/ngo/login");
    router.refresh();
  }

  return (
    <NavBar
      brand="PawAlert"
      tag="Organization"
      home="/ngo"
      links={[
        { href: "/ngo", label: "Dashboard", exact: true },
        { href: "/ngo/volunteers", label: "Volunteers" },
        { href: "/ngo/profile", label: "Profile" },
        { href: "/ngo/notifications", label: "Notifications" },
      ]}
    >
      <BellMenu audience="ngo" />
      {org && (
        <span className="text-sm font-semibold text-stone-700">
          {org.name}
          {org.demoAccess && (
            <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900">
              {DEMO_ACCESS_LABEL}
            </span>
          )}
          {!org.verified && (
            <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
              Pending verification
            </span>
          )}
        </span>
      )}
      <button
        onClick={logout}
        className="rounded-md border border-stone-400 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100"
      >
        Log out
      </button>
    </NavBar>
  );
}
