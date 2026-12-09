"use client";

import { Suspense, type ReactNode } from "react";
import Sidebar, { type NavItem } from "./Sidebar";
import TopBar from "./TopBar";

// Frame for the organization, volunteer and admin areas: a sidebar (bottom tab bar on mobile) and a top
// bar. It is rendered by the area layout, so it stays mounted while pages change.
export default function AppShell({
  brand,
  tag,
  home,
  items,
  title,
  actions,
  children,
}: {
  brand: string;
  tag: string;
  home: string;
  items: NavItem[];
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-1">
      <Suspense fallback={<div className="hidden w-56 shrink-0 border-r border-line bg-surface md:block" />}>
        <Sidebar brand={brand} tag={tag} home={home} items={items} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
        <TopBar title={title}>{actions}</TopBar>
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
