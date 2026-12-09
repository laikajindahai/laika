"use client";

import Logo from "./Logo";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  badge?: number;
}

// Left sidebar from md up; a bottom tab bar below that. It lives in the area layout, so it persists
// across pages and never remounts on navigation.
export default function Sidebar({ brand, tag, home, items, footer }: { brand: string; tag: string; home: string; items: NavItem[]; footer?: ReactNode }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  // An item may carry ?tab=x (the organization sidebar splits one page into Offers and Active cases).
  const active = (i: NavItem) => {
    const [p, q] = i.href.split("?");
    if (q) return path === p && tab === new URLSearchParams(q).get("tab");
    if (i.exact) return path === p && (p !== "/ngo" || !tab);
    return path === p || path.startsWith(`${p}/`);
  };
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <Link href={home} aria-label={`${brand} ${tag} home`} className="flex min-h-16 flex-col justify-center gap-1 border-b border-line px-4 py-3">
          <Logo tagline={false} />
          <span className="text-xs font-medium uppercase tracking-wide text-muted">{tag}</span>
        </Link>
        <nav aria-label={`${tag} navigation`} className="flex flex-1 flex-col gap-0.5 p-2">
          {items.map((i) => {
            const on = active(i);
            const Ic = i.icon;
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-150",
                  on ? "bg-hover text-fg" : "text-muted hover:bg-hover hover:text-fg",
                )}
              >
                <Ic size={20} strokeWidth={1.75} aria-hidden />
                <span className="flex-1">{i.label}</span>
                {i.badge ? <span className="tnum text-xs text-muted">{i.badge}</span> : null}
              </Link>
            );
          })}
        </nav>
        {footer && <div className="border-t border-line p-2">{footer}</div>}
      </aside>
      <nav
        aria-label={`${tag} navigation`}
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {items.map((i) => {
          const on = active(i);
          const Ic = i.icon;
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={cn("flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs transition-colors duration-150", on ? "text-fg" : "text-muted")}
            >
              <Ic size={20} strokeWidth={1.75} aria-hidden />
              {i.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
