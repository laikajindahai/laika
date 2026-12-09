"use client";

import { Phone } from "lucide-react";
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
    <div className={`border-b border-line px-4 py-3 last:border-b-0 ${n.read ? "" : "bg-raised"}`}>
      <button type="button" onClick={open} className="flex w-full items-start gap-3 text-left">
        <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-critical"}`} aria-label={n.read ? "Read" : "Unread"} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{n.title}</span>
          <span className="block text-sm text-muted">{n.body}</span>
          <span className="tnum block pt-0.5 text-xs text-muted">{formatAgo(n.createdAt, now)}</span>
        </span>
      </button>
      {n.callPhone && (
        <a
          href={`tel:${n.callPhone.replace(/s/g, "")}`}
          onClick={() => markRead(n.id)}
          className="ml-4 mt-2 inline-flex min-h-12 items-center gap-2 rounded-md bg-yellow px-5 text-base font-medium text-black transition-colors hover:bg-yellow-hover"
        >
          <Phone size={20} strokeWidth={1.75} aria-hidden />
          Call {n.callPhone}
        </a>
      )}
    </div>
  );
}
