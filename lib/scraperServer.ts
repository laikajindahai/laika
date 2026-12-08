import { load } from "../scraper/src/config.js";
import { pollSources } from "../scraper/src/connectors.js";
import { ingest } from "../scraper/src/pipeline.js";
import { publicIncident } from "../scraper/src/privacy.js";
import type { IntakeResponse, PollResponse, ScraperStatus, WebIncident } from "./webSignals";

// Server side of the web-signal intake. Wraps the vendored LAIKA scraper core (see /scraper).
// The app keeps its own queue, so the scraper runs against an in-memory store that just collects
// what it accepts, and the browser adds each accepted signal to the queue.

interface Source {
  id: string;
  type: string;
  url: string;
  permission: string;
  enabled: boolean;
  bengaluru_source: boolean;
  area_id?: string;
}

const MIN_INTERVAL_MIN = Math.max(1, Number(process.env.SCRAPER_MIN_INTERVAL_MIN) || 15);
let lastPollAt = 0; // per server process; the upstream rule is at most one poll per feed every 15 min

// Feeds come from scraper/config/sources.yml and from SCRAPER_RSS_FEEDS (comma separated https
// URLs). Only add feeds you are permitted to use. No feed is assumed to work until a poll succeeds.
export function configuredFeeds(): Source[] {
  const fromFile = (load("sources").sources ?? []) as Source[];
  const bengaluru = process.env.SCRAPER_FEEDS_ARE_BENGALURU === "true";
  const fromEnv: Source[] = (process.env.SCRAPER_RSS_FEEDS ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .map((url, i) => ({
      id: `env-feed-${i + 1}`,
      type: "rss",
      url,
      permission: "public_feed",
      enabled: true,
      bengaluru_source: bengaluru,
    }));
  return [...fromFile.filter((s) => s.enabled), ...fromEnv];
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "invalid URL";
  }
}

export function status(): ScraperStatus {
  const feeds = configuredFeeds();
  const next = lastPollAt ? lastPollAt + MIN_INTERVAL_MIN * 60_000 : 0;
  return {
    feeds: feeds.length,
    feedHosts: feeds.map((f) => hostOf(f.url)),
    lastPollAt: lastPollAt ? new Date(lastPollAt).toISOString() : null,
    nextAllowedAt: next > Date.now() ? new Date(next).toISOString() : null,
    minIntervalMin: MIN_INTERVAL_MIN,
  };
}

function memoryStore() {
  const added: unknown[] = [];
  return {
    added,
    list: () => added,
    add: (incident: { id: string }) => {
      added.push(incident);
      return { inserted: true, id: incident.id };
    },
    health: () => {},
  };
}

// Polls every configured feed once (public HTTPS only, size capped, no retries or evasion).
export async function pollFeeds(): Promise<PollResponse> {
  const sources = configuredFeeds();
  if (sources.length === 0) return { feeds: 0, results: [], incidents: [] };

  const now = Date.now();
  if (lastPollAt && now - lastPollAt < MIN_INTERVAL_MIN * 60_000) {
    return {
      feeds: sources.length,
      throttled: true,
      nextAllowedAt: new Date(lastPollAt + MIN_INTERVAL_MIN * 60_000).toISOString(),
      results: [],
      incidents: [],
    };
  }
  lastPollAt = now;

  const store = memoryStore();
  const results = await pollSources(store, { sources });
  return {
    feeds: sources.length,
    results,
    incidents: store.added.map((i) => publicIncident(i) as WebIncident),
  };
}

// A pasted report or link text. Same filter, geotagging and redaction as a polled post.
export function intakeText(text: string, publishedAt?: string): IntakeResponse {
  try {
    const stamp = publishedAt && Number.isFinite(Date.parse(publishedAt)) ? publishedAt : new Date().toISOString();
    const result = ingest({ text, published_at: stamp, source: "manual" }, memoryStore());
    if (!result.accepted) {
      return { accepted: false, reason: String(result.classification?.reason ?? "not_a_rescue_signal") };
    }
    return { accepted: true, incident: publicIncident(result.incident) as WebIncident };
  } catch (error) {
    return { accepted: false, reason: error instanceof Error ? error.message : "could_not_read" };
  }
}
