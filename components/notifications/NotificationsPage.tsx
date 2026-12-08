"use client";

import { useMemo } from "react";
import Link from "next/link";
import { markAllRead, useNotifications, type Audience, type Notification } from "@/lib/notifications";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { useScope } from "@/lib/useScope";
import NotificationItem, { notificationHref } from "./NotificationItem";

// The full notification list for one area (NGO, volunteer or admin), grouped by case, newest first.
export default function NotificationsPage({ audience }: { audience: Audience }) {
  const scope = useScope(audience);
  const items = useNotifications(audience, scope);
  const data = useStore();
  const now = useNow(30_000);
  const unread = items.filter((n) => !n.read).length;

  // `items` is newest first, so the groups and the rows inside them are too.
  const groups = useMemo(() => {
    const map = new Map<string, Notification[]>();
    for (const n of items) map.set(n.caseId, [...(map.get(n.caseId) ?? []), n]);
    return [...map.entries()];
  }, [items]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Notifications</h1>
        <button
          onClick={() => markAllRead(audience, scope)}
          disabled={unread === 0}
          className="rounded-md border border-stone-400 px-3 py-2 text-sm font-bold hover:bg-stone-100 disabled:opacity-40"
        >
          Mark all read
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No notifications yet.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([caseId, list]) => {
            const c = data?.cases.find((x) => x.id === caseId);
            return (
              <section key={caseId} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                <header className="flex items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-4 py-2.5">
                  <span className="text-sm font-extrabold">{c ? `${c.label} · ${c.landmark}` : caseId}</span>
                  <Link href={notificationHref(audience, caseId)} className="text-xs font-bold underline">
                    Open
                  </Link>
                </header>
                {list.map((n) => (
                  <NotificationItem key={n.id} n={n} now={now} />
                ))}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
