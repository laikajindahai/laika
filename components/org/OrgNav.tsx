"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function OrgNav() {
  const router = useRouter();
  const path = usePathname();

  async function logout() {
    await fetch("/api/org/logout", { method: "POST" });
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
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/org" className="font-extrabold">
            PawAlert <span className="font-semibold text-stone-500">Org</span>
          </Link>
          <nav className="flex gap-1">
            {link("/org", "Queue", path === "/org" || path.startsWith("/org/case"))}
            {link("/org/contacts", "Contacts", path.startsWith("/org/contacts"))}
          </nav>
        </div>
        <button
          onClick={logout}
          className="rounded-md border border-stone-400 px-3 py-1.5 text-sm font-semibold hover:bg-stone-100"
        >
          Log out
        </button>
      </div>
    </header>
  );
}
