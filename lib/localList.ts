import { useSyncExternalStore } from "./reactHooks";
import { getItem, setItem, subscribeBackend } from "./backend";

// A small list document with a React hook. Shared lists (notifications, messages, settings) live on the
// server and the browser holds this role's copy (see lib/backend.ts); local-only lists (AI stats) stay in
// this browser. The hook returns an empty list on the server and on the first client render, so pages
// stay hydration-safe.
export function createListStore<T>(key: string) {
  const EMPTY: T[] = [];
  let cacheRaw: string | null | undefined;
  let cache: T[] = EMPTY;

  function parse(raw: string | null): T[] {
    try {
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? (v as T[]) : [];
    } catch {
      return [];
    }
  }

  function subscribe(cb: () => void) {
    const off = subscribeBackend(cb);
    window.addEventListener("storage", cb);
    return () => {
      off();
      window.removeEventListener("storage", cb);
    };
  }

  function getSnapshot(): T[] {
    const raw = getItem(key);
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      cache = parse(raw);
    }
    return cache;
  }

  return {
    // Kept for callers that poll; the backend notifies on every refresh.
    notify(): void {},
    read(): T[] {
      return parse(getItem(key));
    },
    write(list: T[]): void {
      setItem(key, JSON.stringify(list));
    },
    useList(): T[] {
      return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
    },
  };
}
