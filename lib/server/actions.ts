import "server-only";
import { etaMinutes, VEHICLE_LABEL } from "@/lib/dispatch";
import { distanceKm } from "@/lib/routing";
import { isActiveRescue, statusRank, type Case, type CaseStatus } from "@/lib/types";
import { volunteerView } from "@/lib/volunteers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { advanceCase, runRank, windowMin, type Res } from "./dispatch";
import { logEvent, mutateStore, notify, ConflictError, type Draft } from "./draft";
import { getSettings } from "./settings";

// Case actions for organizations, volunteers and the admin. Each one re-checks ownership and state on
// the server against fresh data, then commits atomically (see mutateStore). Callers pass the verified
// identity (orgId / volunteerId); nothing here trusts the browser.

const fail = (error: string): Res => ({ ok: false, error });
const iso = (ms: number) => new Date(ms).toISOString();
const round1 = (n: number) => Math.round(n * 10) / 10;
const rid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

async function run(fn: () => Promise<Res>): Promise<Res> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ConflictError) return fail(e.message);
    throw e;
  }
}

// ---------------------------------------------------------------- offers

// One database call decides the winner (see accept_offer in the migrations).
export async function acceptOffer(caseId: string, orgId: string): Promise<Res> {
  const { data, error } = await supabaseAdmin().rpc("accept_offer", { p_case: caseId, p_org: orgId });
  if (error) throw new Error(`accept_offer: ${error.message}`);
  const r = data as { ok: boolean; error?: string };
  return r.ok ? { ok: true } : fail(r.error ?? "That offer is no longer open.");
}

export function rejectOffer(caseId: string, orgId: string, reason: string): Promise<Res> {
  return run(async () => {
    const s = await getSettings();
    let token: string | undefined;
    let out: Res = fail("That offer is no longer open.");
    await mutateStore((d) => {
      token = undefined;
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
    if (token) await runRank(caseId, token);
    return out;
  });
}

export function passOffer(caseId: string, orgId: string, partnerId: string): Promise<Res> {
  return run(async () => {
    const s = await getSettings();
    let out: Res = fail("That offer is no longer open.");
    await mutateStore((d) => {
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
      const minutes = windowMin(c, s);
      c.offers.push({
        id: rid("of-"),
        orgId: partner.id,
        offeredAt: iso(nowMs),
        expiresAt: iso(nowMs + minutes * 60_000),
        state: "pending",
        radiusKm: c.offerRadiusKm ?? s.radiusSteps[0],
        distanceKm: km ?? 0,
        passedFrom: orgId,
      });
      notify(d, {
        audience: "ngo",
        recipientId: partner.id,
        caseId: c.id,
        type: "offer_received",
        title: `New ${c.urgency} case near you`,
        body: `${c.label}, ${c.landmark}. ${km ?? 0} km away. Answer within ${minutes} minutes.`,
      });
      logEvent(d, c, `${org.name} passed the case to ${partner.name}`, org.name, true);
      c.updatedAt = iso(nowMs);
      out = { ok: true };
    });
    return out;
  });
}

export async function markOfferSeen(caseId: string, orgId: string): Promise<void> {
  await mutateStore((d) => {
    const o = d.cases.find((x) => x.id === caseId)?.offers.find((x) => x.orgId === orgId && x.state === "pending" && !x.seenAt);
    if (!o) return false;
    o.seenAt = new Date().toISOString();
  });
}

// ---------------------------------------------------------------- volunteers: assignment and field work

export function assignVolunteer(caseId: string, volunteerId: string, by: string, onlyOrgId?: string): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Case not found.");
    await mutateStore((d) => {
      out = assignInDraft(d, caseId, volunteerId, by, onlyOrgId);
      return out.ok;
    });
    return out;
  });
}

function assignInDraft(d: Draft, caseId: string, volunteerId: string, by: string, onlyOrgId?: string): Res {
  const c = d.cases.find((x) => x.id === caseId);
  const v = d.volunteers.find((x) => x.id === volunteerId);
  if (!c || !v) return fail("Case not found.");
  if (onlyOrgId && c.acceptedByOrgId !== onlyOrgId) return fail("Case not found.");
  if (c.status !== "accepted") return fail("This case is not waiting for a volunteer.");
  if (v.orgId !== c.acceptedByOrgId) return fail("That volunteer belongs to another organization.");
  if (v.approval === "pending") return fail(`${v.name} has not been approved yet.`);
  if (!v.onShift) return fail(`${v.name} is off shift.`);
  if (d.cases.some((x) => x.rescuer?.id === v.id && isActiveRescue(x.status))) return fail(`${v.name} is already on a task.`);
  const view = volunteerView(v);
  c.rescuer = { id: v.id, name: v.name, vehicle: view.vehicle, phone: v.phone };
  c.volunteerResponse = "pending";
  c.etaMinutes = etaMinutes(view, c);
  c.status = "volunteer_assigned";
  c.updatedAt = new Date().toISOString();
  // Internal until the volunteer accepts: the citizen is not shown a name that may still decline.
  logEvent(d, c, `Volunteer assigned: ${v.name}`, by, true);
  notify(d, { audience: "volunteer", recipientId: v.id, caseId, type: "volunteer_task", title: "New task", body: `${c.label}, ${c.landmark}. Accept or decline.` });
  return { ok: true };
}

// The volunteer says yes or no. A yes tells the citizen who is coming, with a Call button.
export function volunteerRespond(caseId: string, volunteerId: string, accept: boolean): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Task not found.");
    await mutateStore((d) => {
      out = fail("Task not found.");
      const c = d.cases.find((x) => x.id === caseId);
      if (!c || c.rescuer?.id !== volunteerId || c.status !== "volunteer_assigned" || c.volunteerResponse !== "pending") return false;
      const v = d.volunteers.find((x) => x.id === volunteerId);
      if (!v) return false;
      const orgId = c.acceptedByOrgId ?? "";
      if (accept) {
        c.volunteerResponse = "accepted";
        c.etaMinutes = etaMinutes(volunteerView(v), c);
        logEvent(d, c, `${v.name} accepted the task`, v.name);
        notify(d, {
          audience: "citizen",
          caseId,
          type: "rescuer_assigned",
          title: "Rescuer assigned",
          body: `${v.name} is on the way. Vehicle: ${VEHICLE_LABEL[c.rescuer.vehicle]}. Call: ${v.phone}. ETA ${c.etaMinutes} min.`,
          callPhone: v.phone,
        });
        notify(d, { audience: "ngo", recipientId: orgId, caseId, type: "volunteer_accepted", title: `${v.name} accepted`, body: "The volunteer accepted the task." });
      } else {
        c.rescuer = undefined;
        c.volunteerResponse = undefined;
        c.etaMinutes = undefined;
        c.status = "accepted";
        logEvent(d, c, `${v.name} declined the task`, v.name, true);
        notify(d, { audience: "ngo", recipientId: orgId, caseId, type: "volunteer_declined", title: `${v.name} declined`, body: "Assign another volunteer." });
      }
      c.updatedAt = new Date().toISOString();
      out = { ok: true };
    });
    return out;
  });
}

export type FieldStep = "on_the_way" | "arrived" | "rescued" | "handed_to_vet";

// The volunteer moves the case along in the field. Each step is logged and the right people are told.
export function volunteerAdvance(caseId: string, volunteerId: string, step: FieldStep): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Task not found.");
    await mutateStore((d) => {
      out = fail("Task not found.");
      const c = d.cases.find((x) => x.id === caseId);
      const v = d.volunteers.find((x) => x.id === volunteerId);
      if (!c || !v || c.rescuer?.id !== volunteerId) return false;
      if (c.volunteerResponse !== "accepted") {
        out = fail("Accept the task first.");
        return false;
      }
      const now = new Date().toISOString();
      const r = statusRank(c.status);
      if (step === "on_the_way") {
        if (c.status !== "volunteer_assigned") return false;
        const eta = etaMinutes(volunteerView(v), c);
        c.status = "on_the_way";
        c.acceptedAt = now; // live tracking starts here
        c.startLat = v.lat;
        c.startLng = v.lng;
        c.etaMinutes = eta;
        c.etaSeconds = eta * 60;
        logEvent(d, c, "On the way", v.name);
      } else if (step === "arrived") {
        if (r < 5 || r >= 6) return false;
        c.status = "arrived";
        logEvent(d, c, "Arrived", v.name);
      } else {
        if (r < 5 || r > 6) return false;
        c.status = "rescued";
        c.outcome = step === "handed_to_vet" ? "handed_to_vet" : "rescued";
        logEvent(d, c, step === "handed_to_vet" ? "Handed to a vet" : "Rescued", v.name);
      }
      c.updatedAt = now;
      if (step === "on_the_way") {
        notify(d, { audience: "citizen", caseId, type: "on_the_way", title: "On the way", body: `Live ETA ${c.etaMinutes ?? 0} min. Watch ${v.name} on the map.` });
      } else if (step === "arrived") {
        notify(d, { audience: "citizen", caseId, type: "arrived", title: "Rescuer arrived", body: `${v.name} is at the location.` });
      } else {
        notify(d, {
          audience: "citizen",
          caseId,
          type: "rescued",
          title: step === "handed_to_vet" ? "Handed to a vet" : "Animal rescued",
          body: step === "handed_to_vet" ? "The animal was taken to a vet for treatment. Thank you for reporting." : "The animal has been rescued. Thank you for reporting.",
        });
      }
      notify(d, { audience: "ngo", recipientId: c.acceptedByOrgId ?? "", caseId, type: "case_update", title: `${v.name}: ${step.replace(/_/g, " ")}`, body: "Status updated by the volunteer." });
      out = { ok: true };
    });
    return out;
  });
}

// An NGO takes the assignment back (before the volunteer sets off).
export function unassignVolunteer(caseId: string, by: string, onlyOrgId?: string): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Case not found.");
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c?.rescuer || c.status !== "volunteer_assigned") return false;
      if (onlyOrgId && c.acceptedByOrgId !== onlyOrgId) return false;
      const vid = c.rescuer.id;
      logEvent(d, c, `${c.rescuer.name} was taken off the task`, by, true);
      c.rescuer = undefined;
      c.volunteerResponse = undefined;
      c.etaMinutes = undefined;
      c.status = "accepted";
      c.updatedAt = new Date().toISOString();
      notify(d, { audience: "volunteer", recipientId: vid, caseId, type: "task_cancelled", title: "Task cancelled", body: "Your organization took you off this task." });
      out = { ok: true };
    });
    return out;
  });
}

// Admin-approved preemption: a volunteer leaves a lower-priority case for a CRITICAL one (same NGO).
export function reassignVolunteer(fromCaseId: string, toCaseId: string, volunteerId: string, by = "Admin"): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Case not found.");
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === fromCaseId);
      if (!c?.rescuer || c.rescuer.id !== volunteerId) return false;
      logEvent(d, c, `${c.rescuer.name} reassigned to a more urgent case (approved by ${by})`, by, true);
      logEvent(d, c, "Your rescuer was sent to a more urgent case. We are finding another.", by);
      c.rescuer = undefined;
      c.volunteerResponse = undefined;
      c.etaMinutes = undefined;
      c.etaSeconds = undefined;
      c.acceptedAt = undefined;
      c.startLat = undefined;
      c.startLng = undefined;
      c.status = "accepted";
      c.updatedAt = new Date().toISOString();
      notify(d, { audience: "citizen", caseId: fromCaseId, type: "rescuer_reassigned", title: "Rescuer reassigned", body: "Your rescuer was sent to a more urgent case. We are finding another one for you." });
      notify(d, { audience: "volunteer", recipientId: volunteerId, caseId: fromCaseId, type: "task_cancelled", title: "Task cancelled", body: "You were moved to a more urgent case." });
      out = assignInDraft(d, toCaseId, volunteerId, by);
      if (!out.ok) return false;
    });
    return out;
  });
}

export function closeCase(caseId: string, by: string, onlyOrgId?: string): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Case not found.");
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c || c.status !== "rescued") return false;
      if (onlyOrgId && c.acceptedByOrgId !== onlyOrgId) return false;
      c.status = "closed";
      c.updatedAt = new Date().toISOString();
      logEvent(d, c, "Case closed", by);
      out = { ok: true };
    });
    return out;
  });
}

// ---------------------------------------------------------------- admin: triage, verification, referral

export function confirmTriage(id: string, by = "Admin"): Promise<Res> {
  return run(async () => {
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === id);
      if (!c) return false;
      c.needsHumanConfirm = false;
      c.updatedAt = new Date().toISOString();
      logEvent(d, c, "Triage confirmed by an admin", by, true);
    });
    return { ok: true };
  });
}

export function dismissDuplicate(caseId: string): Promise<Res> {
  return run(async () => {
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c) return false;
      c.possibleDuplicateOf = undefined;
      if (c.status === "under_review" && c.verification?.label !== "Suspicious") c.status = "verified";
      c.updatedAt = new Date().toISOString();
      logEvent(d, c, "Not a duplicate (confirmed by an admin)", "Admin", true);
    });
    await kick(caseId);
    return { ok: true };
  });
}

// Human override of the silent verification score (PRD 9.2). Records who decided, when, and why.
export function setVerificationDecision(id: string, decision: "genuine" | "fake", by = "Admin"): Promise<Res> {
  return run(async () => {
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === id);
      if (!c?.verification) return false;
      const now = new Date().toISOString();
      c.verification = { ...c.verification, decision: { by, decision, at: now } };
      if (decision === "genuine") {
        if (c.status === "under_review" && !c.possibleDuplicateOf) c.status = "verified"; // dispatch takes it from here
        logEvent(d, c, `Marked genuine by ${by}`, by, true);
      } else {
        // Fake: hidden from everyone, and any open offers are withdrawn.
        c.status = "flagged_fake" as CaseStatus;
        for (const o of c.offers) {
          if (o.state === "pending") {
            o.state = "cancelled";
            o.reason = "Case flagged as fake";
            o.decidedAt = now;
            notify(d, { audience: "ngo", recipientId: o.orgId, caseId: c.id, type: "offer_cancelled", title: "Offer withdrawn", body: "The platform withdrew this case." });
          }
        }
        logEvent(d, c, `Flagged as fake by ${by}`, by, true);
        notify(d, { audience: "admin", caseId: id, type: "flagged", title: `Case flagged as fake: ${c.label}`, body: `Flagged by ${by} and hidden from organizations.` });
      }
      c.updatedAt = now;
    });
    if (decision === "genuine") await kick(id);
    return { ok: true };
  });
}

export function logReferral(caseId: string, listingName: string, note?: string): Promise<Res> {
  return run(async () => {
    let out: Res = fail("Case not found.");
    await mutateStore((d) => {
      const c = d.cases.find((x) => x.id === caseId);
      if (!c) return false;
      const text = note?.trim() ? `Note on referral to ${listingName}: ${note.trim()}` : `Admin referred case to ${listingName} by phone`;
      logEvent(d, c, text, "Admin", true);
      out = { ok: true };
    });
    return out;
  });
}

// Dispatch for a case that was just released by a person starts at once, not at the next cron tick.
async function kick(caseId: string): Promise<void> {
  const { dispatchCase } = await import("./dispatch");
  await dispatchCase(caseId);
}

export { kick as dispatchNow, isActiveRescue };
