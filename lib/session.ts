import { useSyncExternalStore } from "react";

// Who is logged in on a dashboard, for display and for scoping what that dashboard shows (an NGO sees
// its own cases; a volunteer sees their own task). The real gate is the httpOnly cookie plus
// proxy.ts. Kept in this browser. Demo grade, not real authentication.

function createSession<T>(key: string) {
  const listeners = new Set<() => void>();
  let cacheRaw: string | null | undefined;
  let cache: T | null = null;

  const readRaw = (): string | null => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    window.addEventListener("storage", cb);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", cb);
    };
  };
  const getSnapshot = (): T | null => {
    const raw = readRaw();
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      try {
        cache = raw ? (JSON.parse(raw) as T) : null;
      } catch {
        cache = null;
      }
    }
    return cache;
  };

  return {
    get: getSnapshot,
    set(value: T | null) {
      try {
        if (value) window.localStorage.setItem(key, JSON.stringify(value));
        else window.localStorage.removeItem(key);
      } catch {
        // storage blocked: the nav just will not show the name
      }
      listeners.forEach((l) => l());
    },
    use: () => useSyncExternalStore(subscribe, getSnapshot, () => null),
  };
}

export interface NgoSession {
  orgId: string;
  name: string;
}
export interface VolunteerSession {
  volunteerId: string;
  name: string;
}
export interface AdminSession {
  name: string;
}

export const ngoSession = createSession<NgoSession>("ngoSession");
export const volunteerSession = createSession<VolunteerSession>("volunteerSession");
export const adminSession = createSession<AdminSession>("adminSession");
