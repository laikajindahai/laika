"use client";

import { useRouter } from "next/navigation";
import { markRead, type Audience, type Notification } from "@/lib/notifications";
import { formatAgo } from "@/lib/useNow";

// Where a notification leads, per area. Citizens open their tracker; NGOs and the admin open the
// case; a volunteer opens their dashboard, where the task is.
export function notificationHref(audience: Audience, caseId: string): string {
  switch (audience) {
    case "citizen":
      return `/track/${caseId}`;
    case "ngo":
      return `/ngo/case/${caseId}`;
    case "admin":
      return `/admin/case/${caseId}`;
    default:
      return "/volunteer";
  }
}

// One notification. Clicking opens its case; a Call button (tel: link) shows for rescuer details.
export default function NotificationItem({
  n,
  now,
  onOpen,
}: {
  n: Notification;
  now: number | null;
  onOpen?: () => void;
}) {
  const router = useRouter();

  function open() {
    markRead(n.id);
    onOpen?.();
    router.push(notificationHref(n.audience, n.caseId));
  }

  return (
    <div className={`border-b border-stone-200 px-4 py-3 last:border-b-0 ${n.read ? "bg-white" : "bg-amber-50"}`}>
      <button onClick={open} className="flex w-full items-start gap-3 text-left">
        <span
          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-red-600"}`}
          aria-label={n.read ? "Read" : "Unread"}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{n.title}</span>
          <span className="block text-sm text-stone-700">{n.body}</span>
          <span className="block pt-0.5 text-xs text-stone-500">{formatAgo(n.createdAt, now)}</span>
        </span>
      </button>
      {n.callPhone && (
        <a
          href={`tel:${n.callPhone.replace(/\s/g, "")}`}
          onClick={() => markRead(n.id)}
          className="ml-5 mt-2 inline-block rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white"
        >
          📞 Call {n.callPhone}
        </a>
      )}
    </div>
  );
}
