"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { markAllRead, useNotifications, type Audience } from "@/lib/notifications";
import { useMyCaseIds } from "@/lib/useMyCaseIds";
import { useNow } from "@/lib/useNow";
import NotificationItem from "./NotificationItem";

// Bell with an unread badge and a dropdown of the latest notifications.
export default function BellMenu({ audience }: { audience: Audience }) {
  const myCases = useMyCaseIds();
  const caseIds = audience === "citizen" ? myCases : undefined;
  const items = useNotifications(audience, caseIds);
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = items.filter((n) => !n.read).length;
  const allHref = audience === "citizen" ? "/notifications" : "/org/notifications";

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        className="relative rounded-full p-2 text-xl hover:bg-stone-100"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-stone-300 bg-white text-left shadow-lg">
          <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5">
            <span className="text-sm font-extrabold">Notifications</span>
            <button
              onClick={() => markAllRead(audience, caseIds)}
              disabled={unread === 0}
              className="text-xs font-bold underline disabled:opacity-40"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-center text-sm text-stone-500">Nothing yet.</p>
            ) : (
              items.slice(0, 8).map((n) => (
                <NotificationItem key={n.id} n={n} now={now} onOpen={() => setOpen(false)} />
              ))
            )}
          </div>
          <Link
            href={allHref}
            onClick={() => setOpen(false)}
            className="block border-t border-stone-200 px-4 py-2.5 text-center text-sm font-bold hover:bg-stone-50"
          >
            See all
          </Link>
        </div>
      )}
    </div>
  );
}
