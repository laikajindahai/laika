"use client";

import { useRouter } from "next/navigation";
import { volunteerSession } from "@/lib/session";
import { useVolunteer } from "@/lib/useVolunteer";
import BellMenu from "@/components/notifications/BellMenu";
import NavBar from "@/components/NavBar";

// Navigation for volunteers. It only links inside the volunteer area.
export default function VolunteerNav() {
  const router = useRouter();
  const { me } = useVolunteer();

  async function logout() {
    await fetch("/api/volunteer/logout", { method: "POST" });
    volunteerSession.set(null);
    router.replace("/volunteer/login");
    router.refresh();
  }

  return (
    <NavBar
      brand="PawAlert"
      tag="Volunteer"
      home="/volunteer"
      links={[
        { href: "/volunteer", label: "My task", exact: true },
        { href: "/volunteer/notifications", label: "Notifications" },
      ]}
    >
      <BellMenu audience="volunteer" />
      {me && <span className="text-sm font-semibold text-stone-700">{me.name}</span>}
      <button
        onClick={logout}
        className="rounded-md border border-stone-400 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100"
      >
        Log out
      </button>
    </NavBar>
  );
}
