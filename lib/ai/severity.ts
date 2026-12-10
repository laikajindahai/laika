// Severity floor. Gemini reports facts (bleeding, breathing, standing, findings with a severity) and a tier.
// Code then raises the tier from those facts, so a mis-set tier can never under-triage what the model itself saw.
// It only ever raises, never lowers (over-triage on purpose: a false HIGH costs time, a missed CRITICAL costs a life).

type Urgency = "CRITICAL" | "HIGH" | "WATCH" | "LOW";
export const SEVERITIES = ["none", "mild", "moderate", "severe"] as const;
export type Severity = (typeof SEVERITIES)[number];
const RANK: Record<Urgency, number> = { CRITICAL: 0, HIGH: 1, WATCH: 2, LOW: 3 };

export interface SeverityFacts {
  animal_present: string;
  severity: Severity;
  bleeding: boolean;
  breathing_difficulty: boolean;
  unable_to_stand: boolean;
  emaciated: boolean;
  visible_findings: { severity: "mild" | "moderate" | "severe" }[];
}

// The lowest urgency these facts allow, and why.
export function severityFloor(f: SeverityFacts): { floor: Urgency; why: string | null } {
  if (f.animal_present === "no") return { floor: "LOW", why: null };
  const severeFinding = f.visible_findings.some((x) => x.severity === "severe");
  if (f.breathing_difficulty) return { floor: "CRITICAL", why: "breathing difficulty" };
  if (f.bleeding && (f.severity === "severe" || f.severity === "moderate" || severeFinding)) return { floor: "CRITICAL", why: "bleeding with a serious injury" };
  if (f.severity === "severe" || severeFinding) return { floor: "HIGH", why: "severe injury or condition" };
  if (f.unable_to_stand) return { floor: "HIGH", why: "cannot stand" };
  if (f.bleeding) return { floor: "HIGH", why: "bleeding" };
  if (f.emaciated) return { floor: "WATCH", why: "emaciated" };
  if (f.severity === "moderate") return { floor: "WATCH", why: "moderate injury or condition" };
  // Mild (a minor wound, a skin problem, ticks, limping but mobile) is WATCH in the tier definitions, never LOW.
  if (f.severity === "mild" || f.visible_findings.length > 0) return { floor: "WATCH", why: "visible injury or condition" };
  return { floor: "LOW", why: null };
}

export function applySeverityFloor<T extends SeverityFacts & { urgency: Urgency; urgency_reasons: string[] }>(a: T): T {
  const { floor, why } = severityFloor(a);
  if (!why || RANK[floor] >= RANK[a.urgency]) return a;
  return { ...a, urgency: floor, urgency_reasons: [...a.urgency_reasons, `Raised to ${floor} by rule: ${why}`].slice(0, 6) };
}
