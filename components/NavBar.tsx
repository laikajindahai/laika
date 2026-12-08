"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavLink {
  href: string;
  label: string;
  exact?: boolean; // match only this path, not paths below it
}

// Top bar shared by the NGO, admin and volunteer areas. Each area passes only its own links, so
// nothing here points to another area.
export default function NavBar({
  brand,
  tag,
  home,
  links,
  children,
}: {
  brand: string;
  tag: string;
  home: string;
  links: NavLink[];
  children?: React.ReactNode;
}) {
  const path = usePathname();
  const active = (l: NavLink) => (l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`));
  return (
    <header className="border-b border-stone-300 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-3">
        <div className="flex flex-wrap items-center gap-6">
          <Link href={home} className="font-extrabold">
            {brand} <span className="font-semibold text-stone-500">{tag}</span>
          </Link>
          <nav className="flex flex-wrap gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  active(l) ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">{children}</div>
      </div>
    </header>
  );
}
