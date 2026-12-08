import { useSyncExternalStore } from "react";

// Who is logged in on the org side, for display only (the real gate is the httpOnly cookie
// plus proxy.ts). Kept in this browser. Demo grade, not real authentication.
export interface OrgSession {
  orgId?: string; // set when logged in with a registered account
  name: string;
}

const KEY = "orgSession";
const listeners = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: OrgSession | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot(): OrgSession | null {
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cache = raw ? (JSON.parse(raw) as OrgSession) : null;
    } catch {
      cache = null;
    }
  }
  return cache;
}

export function setOrgSession(s: OrgSession | null): void {
  try {
    if (s) window.localStorage.setItem(KEY, JSON.stringify(s));
    else window.localStorage.removeItem(KEY);
  } catch {
    // storage blocked: the nav just will not show the name
  }
  listeners.forEach((l) => l());
}

export function useOrgSession(): OrgSession | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
