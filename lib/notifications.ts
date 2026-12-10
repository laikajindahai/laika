import { useEffect, useMemo } from "./reactHooks";
import { action } from "./backend";
import { createListStore } from "./localList";

// In-app notifications, kept in this browser only (localStorage "notifications").
// Each audience only ever sees its own: citizens see their own cases (the case ids in "myReports"),
// NGOs and volunteers see what is addressed to them, and the admin sees the platform-level ones.

export type Audience = "citizen" | "ngo" | "volunteer" | "admin";

export type NotificationType =
  // citizen
  | "received"
  | "triaged"
  | "help_found"
  | "rescuer_assigned"
  | "on_the_way"
  | "arrived"
  | "rescued"
  | "merged"
  | "rescuer_reassigned"
  // ngo
  | "offer_received"
  | "offer_cancelled"
  | "offer_expired"
  | "volunteer_accepted"
  | "volunteer_declined"
  | "case_update"
  // volunteer
  | "volunteer_task"
  | "task_cancelled"
  // admin
  | "new_case"
  | "critical_waiting"
  | "needs_confirm"
  | "unaccepted"
  | "merged_report"
  | "possible_duplicate"
  | "flagged"
  | "under_review"
  // messages
  | "citizen_message"
  | "volunteer_message";

export interface Notification {
  id: string;
  audience: Audience;
  recipientId?: string; // the NGO or volunteer it is addressed to
  caseId: string;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: string; // ISO
  read: boolean;
  callPhone?: string; // shows a Call button (tel: link)
}

export type NewNotification = Omit<Notification, "id" | "createdAt" | "read">;

const store = createListStore<Notification>("notifications");
const POLL_MS = 2000;
let counter = 0;

// `once` skips the notification when the same audience, recipient, case and type already has one.
export function addNotification(n: NewNotification, opts?: { once?: boolean }): Notification | null {
  const list = store.read();
  if (
    opts?.once &&
    list.some(
      (x) =>
        x.audience === n.audience && x.recipientId === n.recipientId && x.caseId === n.caseId && x.type === n.type,
    )
  ) {
    return null;
  }
  const created: Notification = {
    ...n,
    id: `n-${Date.now().toString(36)}-${(counter++).toString(36)}`,
    createdAt: new Date().toISOString(),
    read: false,
  };
  store.write([...list, created]);
  return created;
}

// Who a notification list is for: case ids (citizen), a recipient id (ngo, volunteer), or nothing (admin).
export type Scope = string[] | undefined;

function matches(n: Notification, audience: Audience, scope: Scope): boolean {
  if (n.audience !== audience) return false;
  if (audience === "admin") return true;
  if (audience === "citizen") return (scope ?? []).includes(n.caseId);
  return n.recipientId !== undefined && (scope ?? []).includes(n.recipientId);
}

export function getNotifications(audience: Audience, scope?: Scope): Notification[] {
  return store
    .read()
    .filter((n) => matches(n, audience, scope))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function markReadImpl(id: string): void {
  store.write(store.read().map((n) => (n.id === id ? { ...n, read: true } : n)));
}

export function markAllReadImpl(audience: Audience, scope?: Scope): void {
  store.write(store.read().map((n) => (matches(n, audience, scope) ? { ...n, read: true } : n)));
}

export function unreadCount(audience: Audience, scope?: Scope): number {
  return store.read().filter((n) => !n.read && matches(n, audience, scope)).length;
}

// Live list, newest first. Updates through the "storage" event (other tabs) and a 2-second poll.
export function useNotifications(audience: Audience, scope?: Scope): Notification[] {
  const all = store.useList();
  useEffect(() => {
    const t = setInterval(store.notify, POLL_MS);
    return () => clearInterval(t);
  }, []);
  const key = scope?.join(",") ?? "";
  return useMemo(
    () =>
      all
        .filter((n) => matches(n, audience, key ? key.split(",") : []))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [all, audience, key],
  );
}

// Drop notifications that no longer apply (for example after a merge is undone).
export function removeNotifications(where: (n: Notification) => boolean): void {
  store.write(store.read().filter((n) => !where(n)));
}

// Replaces the whole list (used when the demo data is loaded).
export function replaceNotifications(list: Notification[]): void {
  store.write(list);
}

// Every notification, unfiltered.
export const useAllNotifications = store.useList;

// Changes to shared data run on the server (see lib/backend.ts).
export const markRead = action("markRead", markReadImpl);
export const markAllRead = action("markAllRead", markAllReadImpl);
