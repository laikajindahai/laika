"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { markRead, useNotifications, type Audience, type Notification } from "@/lib/notifications";
import { useScope } from "@/lib/useScope";
import { notificationHref } from "./NotificationItem";

const SHOW_MS = 5000;

// Small toast when a new notification arrives. Only notifications created after this page
// opened pop up, so history is never replayed.
export default function Toaster({ audience }: { audience: Audience }) {
  const router = useRouter();
  const scope = useScope(audience);
  const items = useNotifications(audience, scope);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const seen = useRef(new Set<string>());
  const openedAt = useRef<number | null>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  useEffect(() => {
    if (openedAt.current === null) return;
    const fresh = items.filter(
      (n) => !seen.current.has(n.id) && !n.read && new Date(n.createdAt).getTime() >= openedAt.current!,
    );
    for (const n of items) seen.current.add(n.id);
    if (fresh.length === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to new notifications from outside React
    setToasts((t) => [...fresh.reverse(), ...t].slice(0, 3));
    for (const n of fresh) {
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), SHOW_MS);
    }
  }, [items]);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((n) => (
        <div
          key={n.id}
          role="status"
          className="pointer-events-auto rounded-xl border border-stone-300 bg-white p-3 shadow-lg"
        >
          <button
            className="block w-full text-left"
            onClick={() => {
              markRead(n.id);
              setToasts((t) => t.filter((x) => x.id !== n.id));
              router.push(notificationHref(n.audience, n.caseId));
            }}
          >
            <span className="block text-sm font-bold">🔔 {n.title}</span>
            <span className="block text-sm text-stone-700">{n.body}</span>
          </button>
        </div>
      ))}
    </div>
  );
}
