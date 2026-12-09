import { addNotification } from "./notifications";
import { distanceKm } from "./routing";
import { getSettings, type Settings } from "./settings";
import { logEvent, mutate, type ActionResult } from "./store";
import { isFlagged } from "./verify";
import type { Case, Offer, Org, StoreData } from "./types";

// The offer flow. A verified case is offered to the nearest verified NGOs that suit it, inside a
// search radius (5 km, then 10, then 20). CRITICAL cases go to the top 3 at once and the first NGO to
// accept wins; other cases go one NGO at a time. A reject or a timeout moves on to the next NGO. When
// the radius is used up the case lands in the admin "Unaccepted" list.
//
// Everything is state in localStorage. `tickOffers` runs every couple of seconds from whichever
// dashboard is open, and it only acts on what the state says, so two open tabs cannot double up.

const CITY = { lat: 12.9716, lng: 77.5946 }; // used when a case has no pin
const round1 = (n: number) => Math.round(n * 10) / 10;
const iso = (ms: number) => new Date(ms).toISOString();

// Hospitals, veterinarians and NGOs are matched the same way: by distance (below), and by whether
// they handle the species, are open right now, and have room.
function suits(o: Org, c: Case, nowMs: number): boolean {
  if (o.species.length > 0 && c.species !== "other" && !o.species.includes(c.species)) return false;
  const hour = new Date(nowMs).getHours();
  if (!o.open24x7 && (hour < 8 || hour >= 21)) return false; // otherwise open roughly 8 am to 9 pm
  if (o.kennels.total > 0 && o.kennels.used >= o.kennels.total) return false; // no room
  return true;
}

function candidates(d: StoreData, c: Case, radiusKm: number, exclude: Set<string>): { org: Org; km: number }[] {
  const at = c.lat !== undefined && c.lng !== undefined ? { lat: c.lat, lng: c.lng } : CITY;
  return d.orgs
    .filter((o) => o.verified && suits(o, c, Date.now()) && !exclude.has(o.id))
    .map((org) => ({ org, km: round1(distanceKm(at.lat, at.lng, org.lat, org.lng)) }))
    .filter((x) => x.km <= radiusKm)
    .sort((a, b) => a.km - b.km);
}

function windowMin(c: Case, s: Settings): number {
  return c.urgency === "CRITICAL" ? s.criticalTimeoutMin : s.timeoutMin;
}

function offerTo(c: Case, org: Org, km: number, radius: number, nowMs: number, minutes: number, extra?: Partial<Offer>) {
  const offer: Offer = {
    id: `of-${nowMs.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`,
    orgId: org.id,
    offeredAt: iso(nowMs),
    expiresAt: iso(nowMs + minutes * 60_000),
    state: "pending",
    radiusKm: radius,
    distanceKm: km,
    ...extra,
  };
  c.offers.push(offer);
  addNotification({
    audience: "ngo",
    recipientId: org.id,
    caseId: c.id,
    type: "offer_received",
    title: `New ${c.urgency} case near you`,
    body: `${c.label}, ${c.landmark}. ${km} km away. ${c.urgency === "CRITICAL" ? "The first organization to accept gets it. " : ""}Answer within ${minutes} minutes.`,
  });
}

// Offers the case to the next NGO (or NGOs), widening the radius when nobody is left in range.
function openNextOffers(d: StoreData, c: Case, nowMs: number, s: Settings) {
  const exclude = new Set(c.offers.map((o) => o.orgId));
  let radius = c.offerRadiusKm ?? s.radiusSteps[0];
  c.offerRadiusKm = radius;
  for (;;) {
    const picks = candidates(d, c, radius, exclude);
    if (picks.length > 0) {
      const take = c.urgency === "CRITICAL" ? s.criticalParallel : 1;
      const chosen = picks.slice(0, take);
      const minutes = windowMin(c, s);
      for (const p of chosen) offerTo(c, p.org, p.km, radius, nowMs, minutes);
      logEvent(
        d,
        c,
        chosen.length > 1
          ? `Offered to ${chosen.length} nearby organizations at once (${c.urgency}, radius ${radius} km, ${minutes} minute window)`
          : `Offered to ${chosen[0].org.name} (${c.urgency}, radius ${radius} km, ${minutes} minute window)`,
        "System",
        true,
      );
      return;
    }
    const next = s.radiusSteps.find((x) => x > radius);
    if (next === undefined) {
      c.status = "unaccepted";
      logEvent(d, c, `Rejected by all organizations within ${radius} km: moved to the admin Unaccepted list`, "System", true);
      addNotification({
        audience: "admin",
        caseId: c.id,
        type: "unaccepted",
        title: `Unaccepted: ${c.label}`,
        body: `${c.landmark}. No organization accepted it within ${radius} km. Widen the radius or route it by hand.`,
      });
      return;
    }
    radius = next;
    c.offerRadiusKm = radius;
    logEvent(d, c, `Widened the search to ${radius} km`, "System", true);
  }
}

// Moves one case along: starts offers for a newly verified case, times out slow NGOs, and opens the
// next round when nothing is pending. Returns true if anything changed.
function progress(d: StoreData, c: Case, nowMs: number, s: Settings): boolean {
  let changed = false;

  if (c.status === "verified" && c.urgency !== "LOW" && !c.possibleDuplicateOf && !isFlagged(c)) {
    c.status = "offered";
    c.offerRadiusKm = c.offerRadiusKm ?? s.radiusSteps[0];
    changed = true;
  }
  if (c.status !== "offered") return changed;

  for (const o of c.offers) {
    if (o.state === "pending" && Date.parse(o.expiresAt) <= nowMs) {
      o.state = "timeout";
      o.decidedAt = iso(nowMs);
      const org = d.orgs.find((x) => x.id === o.orgId);
      logEvent(d, c, `${org?.name ?? "An organization"} did not respond in time`, "System", true);
      addNotification({
        audience: "ngo",
        recipientId: o.orgId,
        caseId: c.id,
        type: "offer_expired",
        title: "Offer expired",
        body: `You did not answer in time for the ${c.label} at ${c.landmark}. It moved on to another organization.`,
      });
      changed = true;
    }
  }
  if (!c.offers.some((o) => o.state === "pending")) {
    openNextOffers(d, c, nowMs, s);
    changed = true;
  }
  if (changed) c.updatedAt = iso(nowMs);
  return changed;
}

// Called every couple of seconds by the engine component.
export function tickOffers(): void {
  const s = getSettings();
  mutate((d) => {
    const nowMs = Date.now();
    let any = false;
    for (const c of d.cases) any = progress(d, c, nowMs, s) || any;
    return any;
  });
}

const fail = (error: string): ActionResult => ({ ok: false, error });

// An NGO says yes. The first accept wins; the other pending offers are withdrawn.
export function acceptOffer(caseId: string, orgId: string): ActionResult {
  let out: ActionResult = fail("That offer is no longer open.");
  let orgName = "";
  const withdrawn: string[] = [];
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    const offer = c?.offers.find((o) => o.orgId === orgId && o.state === "pending");
    if (!c || !org || !offer || c.status !== "offered") return false;
    const now = new Date().toISOString();
    offer.state = "accepted";
    offer.decidedAt = now;
    for (const o of c.offers) {
      if (o.state === "pending") {
        o.state = "cancelled";
        o.reason = "Accepted by another organization";
        o.decidedAt = now;
        withdrawn.push(o.orgId);
      }
    }
    c.status = "accepted";
    c.acceptedByOrgId = orgId;
    c.updatedAt = now;
    logEvent(d, c, `Help found: accepted by ${org.name}`, org.name);
    orgName = org.name;
    out = { ok: true };
  });
  if (out.ok) {
    addNotification({
      audience: "citizen",
      caseId,
      type: "help_found",
      title: `Help found: ${orgName}`,
      body: "A rescue organization accepted your report and is arranging a volunteer.",
    });
    for (const id of withdrawn) {
      addNotification({
        audience: "ngo",
        recipientId: id,
        caseId,
        type: "offer_cancelled",
        title: "Offer withdrawn",
        body: "Another organization accepted this case first.",
      });
    }
  }
  return out;
}

// An NGO says no, with a reason. The case moves straight on to the next NGO.
export function rejectOffer(caseId: string, orgId: string, reason: string): ActionResult {
  let out: ActionResult = fail("That offer is no longer open.");
  const s = getSettings();
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    const offer = c?.offers.find((o) => o.orgId === orgId && o.state === "pending");
    if (!c || !org || !offer || c.status !== "offered") return false;
    offer.state = "rejected";
    offer.reason = reason;
    offer.decidedAt = new Date().toISOString();
    logEvent(d, c, `${org.name} rejected: ${reason.toLowerCase()}`, org.name, true);
    progress(d, c, Date.now(), s);
    out = { ok: true };
  });
  return out;
}

// An NGO hands the offer to a partner NGO instead of answering itself.
export function passOffer(caseId: string, orgId: string, partnerId: string): ActionResult {
  let out: ActionResult = fail("That offer is no longer open.");
  const s = getSettings();
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    const partner = d.orgs.find((x) => x.id === partnerId);
    const offer = c?.offers.find((o) => o.orgId === orgId && o.state === "pending");
    if (!c || !org || !offer || c.status !== "offered") return false;
    if (!partner || !partner.verified || c.offers.some((o) => o.orgId === partnerId)) {
      out = fail("That partner cannot take this case. Pick another, or reject it.");
      return false;
    }
    const nowMs = Date.now();
    offer.state = "passed";
    offer.reason = `Passed to ${partner.name}`;
    offer.decidedAt = iso(nowMs);
    const km = c.lat !== undefined && c.lng !== undefined ? round1(distanceKm(c.lat, c.lng, partner.lat, partner.lng)) : undefined;
    offerTo(c, partner, km ?? 0, c.offerRadiusKm ?? s.radiusSteps[0], nowMs, windowMin(c, s), { passedFrom: orgId });
    logEvent(d, c, `${org.name} passed the case to ${partner.name}`, org.name, true);
    c.updatedAt = iso(nowMs);
    out = { ok: true };
  });
  return out;
}

// Admin: widen the search for an unaccepted case.
export function widenRadius(caseId: string, by = "Admin"): ActionResult {
  let out: ActionResult = fail("Case not found.");
  const s = getSettings();
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    if (!c || (c.status !== "unaccepted" && c.status !== "offered")) return false;
    const widest = Math.max(c.offerRadiusKm ?? 0, ...s.radiusSteps);
    c.offerRadiusKm = widest * 2;
    c.status = "offered";
    logEvent(d, c, `Search radius widened to ${c.offerRadiusKm} km by ${by}`, by, true);
    // Radius steps beyond the last one: look straight at the new radius.
    const exclude = new Set(c.offers.map((o) => o.orgId));
    const picks = candidates(d, c, c.offerRadiusKm, exclude);
    if (picks.length === 0) {
      c.status = "unaccepted";
      logEvent(d, c, `No other organization within ${c.offerRadiusKm} km`, "System", true);
    } else {
      const minutes = windowMin(c, s);
      const nowMs = Date.now();
      for (const p of picks.slice(0, c.urgency === "CRITICAL" ? s.criticalParallel : 1)) {
        offerTo(c, p.org, p.km, c.offerRadiusKm, nowMs, minutes);
      }
      logEvent(d, c, `Offered to the next nearest organization within ${c.offerRadiusKm} km`, "System", true);
    }
    c.updatedAt = new Date().toISOString();
    out = { ok: true };
  });
  return out;
}

// Admin: send a case to a chosen NGO by hand, even outside the radius.
export function manualRoute(caseId: string, orgId: string, by = "Admin"): ActionResult {
  let out: ActionResult = fail("Case not found.");
  const s = getSettings();
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    if (!c || !org || !org.verified) {
      out = fail("Pick a verified organization.");
      return false;
    }
    if (c.status !== "unaccepted" && c.status !== "offered" && c.status !== "verified") {
      out = fail("This case already has an organization.");
      return false;
    }
    if (c.offers.some((o) => o.orgId === orgId && o.state === "pending")) {
      out = fail("That organization already has this offer.");
      return false;
    }
    const km = c.lat !== undefined && c.lng !== undefined ? round1(distanceKm(c.lat, c.lng, org.lat, org.lng)) : 0;
    offerTo(c, org, km, c.offerRadiusKm ?? s.radiusSteps[0], Date.now(), s.timeoutMin * 2, { manual: true });
    c.status = "offered";
    c.updatedAt = new Date().toISOString();
    logEvent(d, c, `Routed to ${org.name} by ${by}`, by, true);
    out = { ok: true };
  });
  return out;
}
