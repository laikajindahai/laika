"use client";

import { markAllRead, useNotifications } from "@/lib/notifications";
import { useMyCaseIds } from "@/lib/useMyCaseIds";
import { useNow } from "@/lib/useNow";
import NotificationItem from "@/components/notifications/NotificationItem";
import BackButton from "@/components/ui/BackButton";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

export default function CitizenNotificationsPage() {
  const caseIds = useMyCaseIds();
  const items = useNotifications("citizen", caseIds);
  const now = useNow(30_000);
  const unread = items.filter((n) => !n.read).length;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-5 pb-safe">
      <BackButton fallback="/" label="Home" />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-medium">Notifications</h1>
        <Button onClick={() => markAllRead("citizen", caseIds)} disabled={unread === 0}>
          Mark all read
        </Button>
      </div>

      {items.length === 0 ? (
        <EmptyState title="Updates about your reports appear here." />
      ) : (
        <div className="overflow-hidden rounded-md border border-line">
          {items.map((n) => (
            <NotificationItem key={n.id} n={n} now={now} />
          ))}
        </div>
      )}
    </main>
  );
}
