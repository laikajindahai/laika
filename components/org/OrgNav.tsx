"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRegisteredOrgs } from "@/lib/orgAccounts";
import { setOrgSession, useOrgSession } from "@/lib/orgSession";
import BellMenu from "@/components/notifications/BellMenu";

export default function OrgNav() {
  const router = useRouter();
  const path = usePathname();
  const session = useOrgSession();
  const orgs = useRegisteredOrgs();
  const pending = session?.orgId ? orgs.find((o) => o.id === session.orgId)?.verified === false : false;

  async function logout() {
    await fetch("/api/org/logout", { method: "POST" });
    setOrgSession(null);
    router.replace("/org/login");
    router.refresh();
  }

  const link = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={`rounded-md px-3 py-1.5 text-sm font-semibold ${active ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
    >
      {label}
    </Link>
  );

  return (
    <header className="border-b border-stone-300 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-3">
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/org" className="font-extrabold">
            PawAlert <span className="font-semibold text-stone-500">Org</span>
          </Link>
          <nav className="flex gap-1">
            {link("/org", "Queue", path === "/org" || path.startsWith("/org/case"))}
            {link("/org/contacts", "Contacts", path.startsWith("/org/contacts"))}
            {link("/org/volunteers", "Volunteers", path.startsWith("/org/volunteers"))}
            {link("/org/settings", "Settings", path.startsWith("/org/settings"))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <BellMenu audience="org" />
          {session && (
            <span className="text-sm font-semibold text-stone-700">
              {session.name}
              {pending && (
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
        </div>
      </div>
    </header>
  );
}
