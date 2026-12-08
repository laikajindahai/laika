"use client";

import Link from "next/link";
import { markAllRead, useNotifications } from "@/lib/notifications";
import { useMyCaseIds } from "@/lib/useMyCaseIds";
import { useNow } from "@/lib/useNow";
import NotificationItem from "@/components/notifications/NotificationItem";

export default function CitizenNotificationsPage() {
  const caseIds = useMyCaseIds();
  const items = useNotifications("citizen", caseIds);
  const now = useNow(30_000);
  const unread = items.filter((n) => !n.read).length;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-5">
      <Link href="/" className="text-sm font-bold text-stone-700 underline">
        ← Home
      </Link>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Notifications</h1>
        <button
          onClick={() => markAllRead("citizen", caseIds)}
          disabled={unread === 0}
          className="rounded-xl border-2 border-stone-950 px-3 py-2 text-sm font-bold disabled:opacity-40"
        >
          Mark all read
        </button>
      </div>

      {items.length === 0 ? (
        <p className="text-stone-600">Updates about your reports appear here.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border-2 border-stone-300">
          {items.map((n) => (
            <NotificationItem key={n.id} n={n} now={now} />
          ))}
        </div>
      )}
    </main>
  );
}
