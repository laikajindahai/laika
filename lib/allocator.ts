import { distanceTo, etaMinutes, isEligible, scoreRescuer, VEHICLE_LABEL } from "./dispatch";
import { rescuerPosition } from "./tracking";
import { isActiveRescue, isOpen, type Case, type Urgency, type Volunteer } from "./types";
import { effectiveLabel } from "./verify";

// Resource-aware prioritization (PRD 6.2, 8, 13). Pure: give it the cases, the volunteers and the
// capacity, and it returns a plan with a plain-language reason for every decision. It never
// changes anything by itself. A case is only planned once an NGO has accepted it, and it is only ever
// matched with a volunteer of that same NGO. Assigning is Tier 1 when a volunteer is free; taking a
// volunteer off another case is Tier 2 and always waits for a person to approve it (PRD 37).

const URGENCY_WEIGHT: Record<Urgency, number> = { CRITICAL: 100, HIGH: 70, WATCH: 40, LOW: 10 };
const WAIT_BONUS_CAP = 20; // one point per minute, so a long wait never jumps an urgency tier
const PARAMETER_BONUS_CAP = 25;
const SUSPICIOUS_PENALTY = 50;
const NEEDS_REVIEW_PENALTY = 10;
const ON_SITE_MINUTES = 10; // rough time a volunteer stays busy after arriving

export interface ScoredCase {
  c: Case;
  score: number;
  reason: string; // why it ranks where it does
}

export interface Assignment {
  caseId: string;
  caseLabel: string;
  urgency: Urgency;
  orgId: string;
  rescuer: Volunteer;
  etaMinutes: number;
  score: number;
  reason: string;
}

export interface WaitingCase {
  caseId: string;
  caseLabel: string;
  urgency: Urgency;
  score: number;
  reason: string;
}

// Suggested only. A person approves it (human confirm).
export interface Preemption {
  id: string;
  forCaseId: string;
  forLabel: string;
  fromCaseId: string;
  fromLabel: string;
  rescuer: Volunteer;
  reason: string;
}

export interface Plan {
  scored: ScoredCase[];
  assignments: Assignment[];
  waiting: WaitingCase[];
  preemptions: Preemption[];
  free: Volunteer[];
  busy: { rescuer: Volunteer; caseId: string }[];
  kennelsFree: number;
}

export interface AllocatorInput {
  cases: Case[]; // every case; the engine picks out the open ones
  rescuers: Volunteer[]; // every volunteer, across NGOs
  kennelsFree: number;
  now: number; // ms
  orgNames?: Record<string, string>;
}

const WATER = /water|drown|\bwell\b|lake|river|canal|pond|drain/i;

export function scoreCase(c: Case, now: number): ScoredCase {
  const waitMin = Math.max(0, Math.floor((now - new Date(c.createdAt).getTime()) / 60_000));
  const waitBonus = Math.min(WAIT_BONUS_CAP, waitMin);

  const params = c.parameters.join(" | ");
  const facts: string[] = [];
  let bonus = 0;
  if (/traffic|road|highway/i.test(params)) {
    bonus += 8;
    facts.push("near traffic");
  }
  if (WATER.test(`${params} ${c.summary}`)) {
    bonus += 8;
    facts.push("near water");
  }
  if (/bleeding/i.test(params)) {
    bonus += 8;
    facts.push("bleeding");
  }
  if (/cannot stand|cannot walk|not moving|unresponsive/i.test(params)) {
    bonus += 8;
    facts.push("cannot move");
  }
  bonus = Math.min(PARAMETER_BONUS_CAP, bonus);

  const label = effectiveLabel(c);
  const penalty = label === "Suspicious" ? SUSPICIOUS_PENALTY : label === "Needs review" ? NEEDS_REVIEW_PENALTY : 0;

  const score = URGENCY_WEIGHT[c.urgency] + waitBonus + bonus - penalty;

  const parts = [`${c.urgency} (${URGENCY_WEIGHT[c.urgency]})`];
  if (waitBonus > 0) parts.push(`waiting ${waitMin} min (+${waitBonus})`);
  if (facts.length) parts.push(`${facts.join(", ")} (+${bonus})`);
  if (penalty) parts.push(`${label.toLowerCase()} (-${penalty})`);
  return { c, score, reason: parts.join(", ") };
}

function vehicleWord(v: Volunteer): string {
  return v.vehicle === "none" ? "is on foot" : `has a ${VEHICLE_LABEL[v.vehicle].toLowerCase()}`;
}

export function buildPlan(input: AllocatorInput): Plan {
  const { now, rescuers } = input;
  const orgName = (id: string | undefined) => (id && input.orgNames?.[id]) || "the accepting organization";
  const live = input.cases.filter((c) => isOpen(c.status));

  // Volunteers already out on a case are busy. Each takes one case at a time.
  const active = live.filter((c) => c.rescuer && isActiveRescue(c.status));
  const busyIds = new Set(active.map((c) => c.rescuer!.id));
  const busy = active.flatMap((c) => {
    const r = rescuers.find((x) => x.id === c.rescuer!.id);
    return r ? [{ rescuer: r, caseId: c.id }] : [];
  });
  let free = rescuers.filter((r) => r.onShift && !busyIds.has(r.id));
  const freeAtStart = [...free];

  // Cases an NGO has accepted and that still need a volunteer. LOW cases are handled without one.
  const needing = live
    .filter((c) => c.status === "accepted" && !c.rescuer && c.acceptedByOrgId && c.urgency !== "LOW")
    .map((c) => scoreCase(c, now))
    .sort((a, b) => b.score - a.score || a.c.createdAt.localeCompare(b.c.createdAt));

  // Roughly when the next volunteer of that NGO frees up.
  const nextFree = (orgId: string | undefined): number | null => {
    const times = active
      .filter((a) => a.acceptedByOrgId === orgId)
      .map((c) => {
        if (c.status === "arrived") return 5;
        const pos = rescuerPosition(c, now);
        return (pos ? pos.etaMinutes : (c.etaMinutes ?? 5)) + ON_SITE_MINUTES;
      });
    return times.length ? Math.max(1, Math.min(...times)) : null;
  };

  const assignments: Assignment[] = [];
  const waiting: WaitingCase[] = [];

  for (const { c, score, reason } of needing) {
    const base = { caseId: c.id, caseLabel: `${c.label} · ${c.landmark}`, urgency: c.urgency, score };

    // A suspicious report is ranked, but nobody is sent until a person has looked at it.
    if (effectiveLabel(c) === "Suspicious") {
      waiting.push({ ...base, reason: `Suspicious report. An admin must review it before a volunteer is sent. Ranked on: ${reason}.` });
      continue;
    }

    // Tier 2: low-confidence triage is confirmed by a person before it can drive dispatch.
    if (c.needsHumanConfirm) {
      waiting.push({
        ...base,
        reason: `Triage confidence is ${Math.round(c.confidence * 100)}%, below 75%. A person must confirm it before a volunteer is sent. Ranked on: ${reason}.`,
      });
      continue;
    }

    // Only volunteers of the NGO that accepted the case.
    const mine = free.filter((r) => r.orgId === c.acceptedByOrgId);
    const options = mine.filter((r) => isEligible(c, r)).sort((a, b) => scoreRescuer(c, b) - scoreRescuer(c, a));
    const best = options[0];
    if (best) {
      free = free.filter((r) => r.id !== best.id);
      const eta = etaMinutes(best, c);
      assignments.push({
        ...base,
        orgId: c.acceptedByOrgId!,
        rescuer: best,
        etaMinutes: eta,
        reason: `${reason}. ${best.name} of ${orgName(c.acceptedByOrgId)} is free, ${vehicleWord(best)} and is ${distanceTo(best, c)} km away (ETA ${eta} min).`,
      });
      continue;
    }

    const when = nextFree(c.acceptedByOrgId);
    const soon = when === null ? "" : ` Next free in about ${when} min.`;
    const org = orgName(c.acceptedByOrgId);
    if (mine.length === 0) {
      waiting.push({ ...base, reason: `No volunteer free at ${org}.${soon} Ranked on: ${reason}.` });
    } else {
      waiting.push({
        ...base,
        reason: `No free volunteer at ${org} has the skills for a ${c.species === "other" ? "general" : c.species} case.${soon} Ranked on: ${reason}.`,
      });
    }
  }

  // Preemption: a CRITICAL case is stuck only because its NGO has no free volunteer. Suggest moving
  // a volunteer of that NGO off its lowest-priority active case. Never automatic.
  const preemptions: Preemption[] = [];
  const taken = new Set<string>();
  for (const w of waiting) {
    if (w.urgency !== "CRITICAL" || !w.reason.startsWith("No volunteer free at")) continue;
    const target = needing.find((n) => n.c.id === w.caseId)!.c;
    const victims = active
      .filter((a) => a.urgency !== "CRITICAL" && a.acceptedByOrgId === target.acceptedByOrgId && !taken.has(a.rescuer!.id))
      .map((a) => ({ a, r: rescuers.find((r) => r.id === a.rescuer!.id), score: scoreCase(a, now).score }))
      .filter((x): x is { a: Case; r: Volunteer; score: number } => Boolean(x.r) && isEligible(target, x.r!))
      .sort((x, y) => x.score - y.score);
    const v = victims[0];
    if (!v) {
      w.reason += " Every active rescue at that organization is CRITICAL or cannot be swapped, so nothing is suggested.";
      continue;
    }
    taken.add(v.r.id);
    preemptions.push({
      id: `${w.caseId}:${v.a.id}`,
      forCaseId: w.caseId,
      forLabel: w.caseLabel,
      fromCaseId: v.a.id,
      fromLabel: `${v.a.label} · ${v.a.landmark}`,
      rescuer: v.r,
      reason: `${w.caseLabel} is CRITICAL and ${orgName(target.acceptedByOrgId)} has no free volunteer. ${v.r.name} is on a ${v.a.urgency} case, the lowest-priority active rescue there (score ${v.score}). Reassigning needs your approval.`,
    });
    w.reason += " A reassignment is suggested.";
  }

  return {
    scored: needing,
    assignments,
    waiting,
    preemptions,
    free: freeAtStart,
    busy,
    kennelsFree: input.kennelsFree,
  };
}
