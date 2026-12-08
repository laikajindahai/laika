import { addWebSignal } from "./store";
import type { IntakeResponse, PollResponse, ScraperStatus } from "./webSignals";

// Browser side of the web-signal intake: asks the server routes, then adds what they find to the queue.

export async function fetchScraperStatus(): Promise<ScraperStatus | null> {
  try {
    const res = await fetch("/api/org/scraper/status", { cache: "no-store" });
    return res.ok ? ((await res.json()) as ScraperStatus) : null;
  } catch {
    return null;
  }
}

export interface PollOutcome {
  ok: boolean;
  added: number;
  message: string;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export async function pollWeb(): Promise<PollOutcome> {
  try {
    const res = await fetch("/api/org/scraper/poll", { method: "POST", cache: "no-store" });
    if (!res.ok) return { ok: false, added: 0, message: "Could not check the web. Are you still logged in?" };
    const data = (await res.json()) as PollResponse;

    if (data.feeds === 0) {
      return { ok: true, added: 0, message: "No feeds are set up yet. Add feed URLs to SCRAPER_RSS_FEEDS, or paste a report below." };
    }
    if (data.throttled) {
      return {
        ok: true,
        added: 0,
        message: `Checked recently. Feeds are polled at most every 15 minutes${data.nextAllowedAt ? `; next check after ${time(data.nextAllowedAt)}` : ""}.`,
      };
    }
    let added = 0;
    for (const incident of data.incidents) if (addWebSignal(incident)) added++;
    const down = data.results.filter((r) => r.status === "unavailable").length;
    return {
      ok: true,
      added,
      message: `Checked ${data.feeds} feed${data.feeds === 1 ? "" : "s"}: ${added} new signal${added === 1 ? "" : "s"} added to the queue${down ? `, ${down} feed${down === 1 ? "" : "s"} unavailable` : ""}.`,
    };
  } catch {
    return { ok: false, added: 0, message: "Could not reach the server." };
  }
}

const REASONS: Record<string, string> = {
  insufficient_signals: "That does not look like an animal rescue report (needs an animal and a situation or a place).",
  false_positive_or_commercial: "That looks like an advert or unrelated post, so it was skipped.",
  older_than_14_days: "That post is older than 14 days, so it was skipped.",
  missing_or_invalid_timestamp: "That post has no valid date, so it was skipped.",
  future_timestamp: "That post is dated in the future, so it was skipped.",
};

export async function addPasted(text: string): Promise<PollOutcome> {
  try {
    const res = await fetch("/api/org/scraper/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = (await res.json()) as IntakeResponse;
    if (!data.accepted || !data.incident) {
      return { ok: false, added: 0, message: REASONS[data.reason ?? ""] ?? data.reason ?? "That could not be added." };
    }
    const c = addWebSignal(data.incident);
    return c
      ? { ok: true, added: 1, message: "Added to the queue. A coordinator confirms it before anyone is sent." }
      : { ok: true, added: 0, message: "That signal is already in the queue." };
  } catch {
    return { ok: false, added: 0, message: "Could not reach the server." };
  }
}
