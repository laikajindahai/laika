"use client";

import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { markAllRead, useNotifications, type Audience } from "@/lib/notifications";
import { NOTIFICATIONS_HREF, useScope } from "@/lib/useScope";
import { useNow } from "@/lib/useNow";
import NotificationItem from "./NotificationItem";

// Bell with an unread count and a dropdown of the latest notifications for this area only.
export default function BellMenu({ audience }: { audience: Audience }) {
  const scope = useScope(audience);
  const items = useNotifications(audience, scope);
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = items.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-raised hover:text-fg"
      >
        <Bell size={16} strokeWidth={1.5} aria-hidden />
        {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-critical" />}
      </button>

      {open && (
        <div className="enter absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-line-strong bg-surface text-left">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-medium">Notifications</span>
            <button type="button" onClick={() => markAllRead(audience, scope)} disabled={unread === 0} className="min-h-11 text-xs text-muted underline transition-colors hover:text-fg disabled:opacity-40">
              Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted">Nothing yet.</p>
            ) : (
              items.slice(0, 8).map((n) => <NotificationItem key={n.id} n={n} now={now} onOpen={() => setOpen(false)} />)
            )}
          </div>
          <Link href={NOTIFICATIONS_HREF[audience]} onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm transition-colors hover:bg-raised">
            See all
          </Link>
        </div>
      )}
    </div>
  );
}
