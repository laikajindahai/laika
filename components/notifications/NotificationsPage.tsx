"use client";

import { useMemo } from "react";
import Link from "next/link";
import { markAllRead, useNotifications, type Audience, type Notification } from "@/lib/notifications";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { useScope } from "@/lib/useScope";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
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
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl">Notifications</h1>
        <Button onClick={() => markAllRead(audience, scope)} disabled={unread === 0}>
          Mark all read
        </Button>
      </div>

      {groups.length === 0 ? (
        <EmptyState title="No notifications yet." />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([caseId, list]) => {
            const c = data?.cases.find((x) => x.id === caseId);
            return (
              <section key={caseId} className="overflow-hidden rounded-md border border-line bg-surface">
                <header className="flex items-center justify-between gap-3 border-b border-line bg-raised px-4 py-2.5">
                  <span className="min-w-0 truncate text-sm font-medium">{c ? `${c.label} · ${c.landmark}` : caseId}</span>
                  <Link href={notificationHref(audience, caseId)} className="inline-flex min-h-12 items-center text-sm underline">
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
    </div>
  );
}
