"use client";

import { useCallback, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "./cn";

export interface TabDef {
  id: string;
  label: string;
  count?: number;
}

// Tab state lives in the URL (?tab=...). Switching uses history.replaceState, which Next.js syncs
// into useSearchParams without a navigation, a server request or a remount of the page. Must sit
// inside a Suspense boundary (useSearchParams).
export function useTab(tabs: TabDef[], param = "tab"): [string, (id: string) => void] {
  const sp = useSearchParams();
  const raw = sp.get(param);
  const current = tabs.some((t) => t.id === raw) ? (raw as string) : tabs[0].id;
  const set = useCallback(
    (id: string) => {
      const url = new URL(window.location.href);
      if (id === tabs[0].id) url.searchParams.delete(param);
      else url.searchParams.set(param, id);
      window.history.replaceState(null, "", url);
    },
    [tabs, param],
  );
  return [current, set];
}

export default function Tabs({ tabs, param = "tab", className, children }: { tabs: TabDef[]; param?: string; className?: string; children: (active: string) => ReactNode }) {
  const [active, setActive] = useTab(tabs, param);
  return (
    <div className={className}>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => {
              const i = tabs.findIndex((x) => x.id === active);
              if (e.key === "ArrowRight") setActive(tabs[(i + 1) % tabs.length].id);
              if (e.key === "ArrowLeft") setActive(tabs[(i - 1 + tabs.length) % tabs.length].id);
            }}
            className={cn(
              "-mb-px inline-flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-sm transition-colors duration-150",
              active === t.id ? "border-orange text-fg" : "border-transparent text-muted hover:text-fg",
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="tnum text-xs text-muted">{t.count}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} className="pt-4">
        {children(active)}
      </div>
    </div>
  );
}
