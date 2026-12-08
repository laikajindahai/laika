import { useSyncExternalStore } from "react";

// A small localStorage-backed list with a React hook. The hook returns an empty list on the server
// and on the first client render, so pages stay hydration-safe. Data stays in this browser only.
export function createListStore<T>(key: string) {
  const listeners = new Set<() => void>();
  const EMPTY: T[] = [];
  let cacheRaw: string | null | undefined;
  let cache: T[] = EMPTY;
  let memoryRaw: string | null = null; // fallback when storage is blocked

  function readRaw(): string | null {
    try {
      return window.localStorage.getItem(key) ?? memoryRaw;
    } catch {
      return memoryRaw;
    }
  }

  function parse(raw: string | null): T[] {
    try {
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? (v as T[]) : [];
    } catch {
      return [];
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

  function getSnapshot(): T[] {
    const raw = readRaw();
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      cache = parse(raw);
    }
    return cache;
  }

  return {
    // Tell subscribers to re-read storage (used by pollers; hooks only re-render if data changed).
    notify(): void {
      listeners.forEach((l) => l());
    },
    // Imperative read for event handlers and other non-React code.
    read(): T[] {
      return typeof window === "undefined" ? EMPTY : parse(readRaw());
    },
    write(list: T[]): void {
      const raw = JSON.stringify(list);
      memoryRaw = raw;
      try {
        window.localStorage.setItem(key, raw);
      } catch {
        // quota or private mode: the in-memory copy keeps the demo working
      }
      listeners.forEach((l) => l());
    },
    useList(): T[] {
      return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
    },
  };
}
