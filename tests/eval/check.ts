// Checks one recorded or live model response against a fixture's expectation. Pure, so it is unit-tested.
export interface Expect {
  animal_present?: string[];
  rejection_code?: string[];
  species?: string[];
  needs_human_review?: boolean;
  urgency_not?: string[];
  questions?: number; // exact number of follow-up questions
  safety_flag?: string[];
  urgency?: string[];
  severity?: string[];
  count?: number;
}
export interface Fixture {
  id: string;
  image: string;
  note?: string;
  description?: string; // what the citizen typed with the photo (default: nothing)
  expect: Expect;
}
type Reply = Record<string, unknown>;

// route "questions" has no urgency, species or needs_human_review: only checks that apply to it are run.
export function check(route: "assess" | "questions", reply: Reply, e: Expect): string[] {
  const bad: string[] = [];
  const present = reply.animal_present as string;
  if (e.animal_present && !e.animal_present.includes(present)) bad.push(`animal_present=${present}, wanted ${e.animal_present.join("|")}`);
  if (e.rejection_code && present === "no" && !e.rejection_code.includes(String(reply.rejection_code))) bad.push(`rejection_code=${reply.rejection_code}, wanted ${e.rejection_code.join("|")}`);
  if (present === "no" && reply.rejection_code == null) bad.push("rejected without a code");
  if (route === "assess") {
    if (e.species && !e.species.includes(String(reply.species))) bad.push(`species=${reply.species}, wanted ${e.species.join("|")}`);
    if (e.needs_human_review !== undefined && reply.needs_human_review !== e.needs_human_review) bad.push(`needs_human_review=${reply.needs_human_review}, wanted ${e.needs_human_review}`);
    if (e.urgency_not?.includes(String(reply.urgency))) bad.push(`urgency=${reply.urgency}, must not be ${e.urgency_not.join("|")}`);
    if (e.urgency && !e.urgency.includes(String(reply.urgency))) bad.push(`urgency=${reply.urgency}, wanted ${e.urgency.join("|")}`);
    if (e.severity && !e.severity.includes(String(reply.severity))) bad.push(`severity=${reply.severity}, wanted ${e.severity.join("|")}`);
    if (e.safety_flag && !e.safety_flag.includes(String(reply.safety_flag))) bad.push(`safety_flag=${reply.safety_flag}, wanted ${e.safety_flag.join("|")}`);
    if (e.count !== undefined && reply.count !== e.count) bad.push(`count=${reply.count}, wanted ${e.count}`);
    // A CRITICAL case cannot also say it can wait a day.
    if (reply.urgency === "CRITICAL" && Number(reply.act_within_hours) > 4) bad.push(`CRITICAL but act_within_hours=${reply.act_within_hours}`);
  } else {
    if (e.questions !== undefined) {
      const n = Array.isArray(reply.questions) ? reply.questions.length : -1;
      if (n !== e.questions) bad.push(`questions=${n}, wanted ${e.questions}`);
    }
    bad.push(...questionRules(reply));
  }
  return bad;
}

const words = (t: unknown) => String(t).trim().split(/\s+/).filter(Boolean).length;

// Rules every follow-up question set must satisfy, whatever the photo (brief section 8).
export function questionRules(reply: Reply): string[] {
  const qs = (Array.isArray(reply.questions) ? reply.questions : []) as { text: string; why: string; required: boolean }[];
  const bad: string[] = [];
  const cap = reply.urgency_estimate === "CRITICAL" ? 2 : 4;
  if (qs.length > cap) bad.push(`${qs.length} questions, at most ${cap}`);
  if (qs.filter((q) => q.required).length > 3) bad.push("more than 3 required questions");
  for (const q of qs) {
    if (words(q.text) > 12) bad.push(`question over 12 words: ${q.text}`);
    if (words(q.why) > 15 || !q.why.trim()) bad.push(`why missing or over 15 words: ${q.text}`);
  }
  return bad;
}
