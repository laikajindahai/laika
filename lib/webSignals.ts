import type { Species, Urgency } from "./types";

// Shapes and mapping for "web signals": candidates the scraper finds on the web, or that a
// coordinator pastes in. Shared by the server routes and the browser. No server code here.

export interface WebIncident {
  id: string;
  text: string; // already redacted by the scraper (phones, emails, addresses, links)
  published_at: string;
  source: string;
  species?: string; // scraper group: dogs, cats, cattle, birds, snakes, ...
  geo: {
    lat: number | null;
    lon: number | null;
    area_id: string | null;
    city: string;
    accuracy_m: number | null;
    geo_confidence: number;
    approximate?: boolean;
  };
  classification: {
    urgency: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
    language: string;
    route: string;
    review_only: boolean;
    animal_hits: { group: string; term: string }[];
    situation_hits: { group: string; term: string }[];
  };
  translation_status: string;
}

export interface ScraperStatus {
  feeds: number;
  feedHosts: string[];
  lastPollAt: string | null;
  nextAllowedAt: string | null;
  minIntervalMin: number;
}

export interface PollResponse {
  feeds: number;
  throttled?: boolean;
  nextAllowedAt?: string;
  results: { source: string; posts?: number; accepted?: number; status?: string; error?: string }[];
  incidents: WebIncident[];
}

export interface IntakeResponse {
  accepted: boolean;
  reason?: string;
  incident?: WebIncident;
}

const SPECIES: Record<string, Species> = {
  dogs: "dog",
  cats: "cat",
  cattle: "cow",
  large_animals: "cow",
  birds: "bird",
  snakes: "snake",
};

export function speciesFromGroup(group: string | undefined): Species {
  return (group && SPECIES[group]) || "other";
}

// A web signal is unverified, so a middling one is treated as HIGH (over-triage on purpose).
export function urgencyFromScraper(u: WebIncident["classification"]["urgency"]): Urgency {
  return u === "CRITICAL" ? "CRITICAL" : u === "LOW" ? "LOW" : "HIGH";
}

export function areaName(areaId: string | null): string {
  if (!areaId) return "Bengaluru (area unknown)";
  const words = areaId.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return `${words}, Bengaluru`;
}
