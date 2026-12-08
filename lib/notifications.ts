import { useEffect, useMemo } from "react";
import { createListStore } from "./localList";

// In-app notifications, kept in this browser only (localStorage "notifications").
// Citizens only ever see notifications for their own cases (the case ids in "myReports").

export type Audience = "citizen" | "org";

export type NotificationType =
  // citizen
  | "received"
  | "triaged"
  | "matched"
  | "rescuer_assigned"
  | "on_the_way"
  | "arrived"
  | "rescued"
  | "merged"
  | "rescuer_reassigned"
  // org
  | "new_case"
  | "critical_waiting"
  | "needs_confirm"
  | "rescuer_accepted"
  | "rescuer_declined"
  | "merged_report"
  | "flagged"
  | "citizen_message"
  | "possible_duplicate";

export interface Notification {
  id: string;
  audience: Audience;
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

// `once` skips the notification when the same audience, case and type already has one.
export function addNotification(n: NewNotification, opts?: { once?: boolean }): Notification | null {
  const list = store.read();
  if (opts?.once && list.some((x) => x.audience === n.audience && x.caseId === n.caseId && x.type === n.type)) {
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

function matches(n: Notification, audience: Audience, caseIds?: string[]): boolean {
  return n.audience === audience && (audience === "org" || (caseIds ?? []).includes(n.caseId));
}

export function getNotifications(audience: Audience, caseIds?: string[]): Notification[] {
  return store
    .read()
    .filter((n) => matches(n, audience, caseIds))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function markRead(id: string): void {
  store.write(store.read().map((n) => (n.id === id ? { ...n, read: true } : n)));
}

export function markAllRead(audience: Audience, caseIds?: string[]): void {
  store.write(store.read().map((n) => (matches(n, audience, caseIds) ? { ...n, read: true } : n)));
}

export function unreadCount(audience: Audience, caseIds?: string[]): number {
  return store.read().filter((n) => !n.read && matches(n, audience, caseIds)).length;
}

// Live list, newest first. Updates through the "storage" event (other tabs) and a 2-second poll.
export function useNotifications(audience: Audience, caseIds?: string[]): Notification[] {
  const all = store.useList();
  useEffect(() => {
    const t = setInterval(store.notify, POLL_MS);
    return () => clearInterval(t);
  }, []);
  const key = caseIds?.join(",") ?? "";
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

// Every notification, unfiltered (for example to list a citizen's own sent messages).
export const useAllNotifications = store.useList;
