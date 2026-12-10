import { addNotification } from "./notifications";
import { action, background } from "./backend";
import { advanceCase, runRank, sendToOrgImpl, tickDispatch, widenAndRerankImpl } from "./autoDispatch";
import { distanceKm } from "./routing";
import { getSettings } from "./settings";
import { logEvent, mutate, type ActionResult } from "./store";
import type { Case, Offer, Org } from "./types";

// Organization decisions on offers (accept, decline, pass) and the admin hooks. The automatic part
// (who gets an offer, when) lives in lib/dispatch.ts.

const round1 = (n: number) => Math.round(n * 10) / 10;
const iso = (ms: number) => new Date(ms).toISOString();

// Called every couple of seconds by the engine component. It only acts on what the stored state says.
export function tickOffers(): void {
  tickDispatch();
}

function offerTo(c: Case, org: Org, km: number, radius: number, nowMs: number, minutes: number, extra?: Partial<Offer>) {
  c.offers.push({
    id: `of-${nowMs.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`,
    orgId: org.id,
    offeredAt: iso(nowMs),
    expiresAt: iso(nowMs + minutes * 60_000),
    state: "pending",
    radiusKm: radius,
    distanceKm: km,
    ...extra,
  });
  addNotification({
    audience: "ngo",
    recipientId: org.id,
    caseId: c.id,
    type: "offer_received",
    title: `New ${c.urgency} case near you`,
    body: `${c.label}, ${c.landmark}. ${km} km away. Answer within ${minutes} minutes.`,
  });
}

const fail = (error: string): ActionResult => ({ ok: false, error });

// An NGO says yes. The first accept wins; the other pending offers are withdrawn.
export function acceptOfferImpl(caseId: string, orgId: string): ActionResult {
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
export function rejectOfferImpl(caseId: string, orgId: string, reason: string): ActionResult {
  let out: ActionResult = fail("That offer is no longer open.");
  const s = getSettings();
  let token: string | undefined;
  mutate((d) => {
    const c = d.cases.find((x) => x.id === caseId);
    const org = d.orgs.find((x) => x.id === orgId);
    const offer = c?.offers.find((o) => o.orgId === orgId && o.state === "pending");
    if (!c || !org || !offer || c.status !== "offered") return false;
    offer.state = "rejected";
    offer.reason = reason;
    offer.decidedAt = new Date().toISOString();
    logEvent(d, c, `Offer declined by ${org.name}: ${reason.toLowerCase()}`, org.name, true);
    token = advanceCase(d, c, Date.now(), s).token; // the next wave (or a wider radius) goes out at once
    out = { ok: true };
  });
  if (token) {
    const t = token;
    background(() => runRank(caseId, t));
  }
  return out;
}

// An NGO hands the offer to a partner NGO instead of answering itself.
export function passOfferImpl(caseId: string, orgId: string, partnerId: string): ActionResult {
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
    offerTo(c, partner, km ?? 0, c.offerRadiusKm ?? s.radiusSteps[0], nowMs, c.urgency === "CRITICAL" ? s.criticalTimeoutMin : s.timeoutMin, { passedFrom: orgId });
    logEvent(d, c, `${org.name} passed the case to ${partner.name}`, org.name, true);
    c.updatedAt = iso(nowMs);
    out = { ok: true };
  });
  return out;
}

// Admin: widen the search and re-rank.
export function widenRadiusImpl(caseId: string, by = "Admin"): ActionResult {
  return widenAndRerankImpl(caseId, by);
}

// Admin: send a case to a chosen organization by hand, even outside the radius.
export function manualRouteImpl(caseId: string, orgId: string, by = "Admin"): ActionResult {
  return sendToOrgImpl(caseId, orgId, by);
}

// Changes to shared data run on the server (see lib/backend.ts).
export const acceptOffer = action("acceptOffer", acceptOfferImpl);
export const rejectOffer = action("rejectOffer", rejectOfferImpl);
export const passOffer = action("passOffer", passOfferImpl);
export const widenRadius = action("widenRadius", widenRadiusImpl);
export const manualRoute = action("manualRoute", manualRouteImpl);
