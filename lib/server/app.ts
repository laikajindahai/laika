import "server-only";
// Loads everything the server needs, in order: the Supabase-backed state (installs the server backend),
// the bundled directory, the direct ranking call, then every module that registers actions.
import "./state";
import "./listings";
import "./rank";
import "@/lib/store";
import "@/lib/offers";
import "@/lib/autoDispatch";
import "@/lib/notifications";
import "@/lib/chat";
import "@/lib/settings";
import "@/lib/testData";
import "@/lib/hospitals";
import "@/lib/messages";
import { getSnapshotData, checkOverdueCases } from "@/lib/store";
import { tickOffers } from "@/lib/offers";
import { getItem, setItem } from "@/lib/backend";
import type { Message } from "@/lib/messages";
import type { Notification } from "@/lib/notifications";
import type { StoreData } from "@/lib/types";
import { readState, withDocs, withLock } from "./state";
import type { Docs, Viewer } from "./project";
import { infoOf } from "./viewer";

const TICK_MS = 2000;

const parse = <T,>(raw: string | undefined, fallback: T): T => {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export function docsOf(m: Map<string, string>): Docs {
  return {
    store: parse<StoreData>(m.get("pawalert:v4"), { animals: [], reports: [], cases: [], orgs: [], volunteers: [] }),
    notifications: parse<Notification[]>(m.get("notifications"), []),
    messages: parse<Message[]>(m.get("messages"), []),
    settings: parse<unknown[]>(m.get("platformSettings"), []),
    listingHidden: parse<string[]>(m.get("listingHidden"), []),
  };
}

// The current documents. Seeds the demo data on first use, and advances the platform (offers time out,
// dispatch waves go out, admin alerts fire) at most once every 2 seconds, whoever is polling.
export async function currentState(v: Viewer): Promise<{ rev: string; docs: Map<string, string>; bg: (() => Promise<unknown>)[] }> {
  let s = await readState();
  const bg: (() => Promise<unknown>)[] = [];
  const last = parse<{ at?: number }>(s.docs.get("engine"), {}).at ?? 0;
  if (!s.docs.has("pawalert:v4") || Date.now() - last > TICK_MS) {
    const r = await withLock(infoOf(v), () => {
      const again = parse<{ at?: number }>(getItem("engine") ?? undefined, {}).at ?? 0;
      getSnapshotData(); // seeds the store if empty
      if (Date.now() - again > TICK_MS) {
        tickOffers();
        checkOverdueCases();
        setItem("engine", JSON.stringify({ at: Date.now() }));
      }
    });
    bg.push(...r.bg);
    s = await readState();
  }
  return { ...s, bg };
}

export { withDocs, withLock };
