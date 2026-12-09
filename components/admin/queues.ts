import { isOpen, type Case } from "@/lib/types";

// The review selectors, shared by the Overview counts, the sidebar badge and the Review page.
// Newest first. These only read the cases; nothing here changes them.
export function reviewQueues(cases: Case[]) {
  const sorted = [...cases].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    sorted,
    unaccepted: sorted.filter((c) => c.status === "unaccepted"),
    review: sorted.filter((c) => c.status === "under_review" && !c.possibleDuplicateOf),
    confirm: sorted.filter((c) => c.needsHumanConfirm && isOpen(c.status) && c.status !== "under_review"),
    duplicates: sorted.filter((c) => c.possibleDuplicateOf && isOpen(c.status)),
  };
}

// Minutes from the first offer to the accepted offer, averaged. Null when nothing was accepted yet.
export function avgResponseMin(cases: Case[]): number | null {
  const mins = cases.flatMap((c) => {
    const first = c.offers.map((o) => Date.parse(o.offeredAt)).sort((a, b) => a - b)[0];
    const acc = c.offers.find((o) => o.state === "accepted" && o.decidedAt);
    return first && acc ? [(Date.parse(acc.decidedAt!) - first) / 60_000] : [];
  });
  return mins.length ? Math.round((mins.reduce((a, b) => a + b, 0) / mins.length) * 10) / 10 : null;
}
