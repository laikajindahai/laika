import { useSyncExternalStore } from "./reactHooks";

// The tracking tokens of the reports made on this device (no login). Key: "myReports". A convenience only:
// the server also links reports to this device through an httpOnly cookie.
const KEY = "myReports";
const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cacheList: string[] = [];
const EMPTY: string[] = [];

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): string[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Imperative read for code outside React (for example the verification check).
export function readMyReportIds(): string[] {
  return parse(readRaw());
}

export function addMyReport(reportId: string): void {
  const list = parse(readRaw());
  if (!list.includes(reportId)) list.push(reportId);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage blocked: history just will not persist
  }
  listeners.forEach((l) => l());
}

// Replaces the list (used when the demo data is loaded: this device then owns two seeded reports).
export function setMyReports(ids: string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // storage blocked: history just will not persist
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot(): string[] {
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheList = parse(raw);
  }
  return cacheList;
}

// Newest last. Empty on the server.
export function useMyReports(): string[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}
