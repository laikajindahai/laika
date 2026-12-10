// Checks one recorded or live model response against a fixture's expectation. Pure, so it is unit-tested.
export interface Expect {
  animal_present?: string[];
  rejection_code?: string[];
  species?: string[];
  needs_human_review?: boolean;
  urgency_not?: string[];
  questions?: number; // exact number of follow-up questions
}
export interface Fixture {
  id: string;
  image: string;
  note?: string;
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
  } else if (e.questions !== undefined) {
    const n = Array.isArray(reply.questions) ? reply.questions.length : -1;
    if (n !== e.questions) bad.push(`questions=${n}, wanted ${e.questions}`);
  }
  return bad;
}
