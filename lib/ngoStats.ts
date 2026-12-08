import type { StoreData } from "./types";

export interface NgoStats {
  received: number; // offers sent to this NGO
  accepted: number;
  rejected: number; // rejected or passed on
  expired: number; // not answered in time
  avgResponseMin: number | null;
  rescued: number; // cases it accepted that ended in a rescue
  active: number; // cases it accepted that are still open
}

// This NGO's own numbers, worked out from its offers and cases.
export function ngoStats(data: StoreData, orgId: string): NgoStats {
  const offers = data.cases.flatMap((c) => c.offers.filter((o) => o.orgId === orgId));
  const answered = offers.filter((o) => (o.state === "accepted" || o.state === "rejected" || o.state === "passed") && o.decidedAt);
  const mins = answered.map((o) => (Date.parse(o.decidedAt!) - Date.parse(o.offeredAt)) / 60_000).filter((m) => m >= 0);
  const mine = data.cases.filter((c) => c.acceptedByOrgId === orgId);
  return {
    received: offers.length,
    accepted: offers.filter((o) => o.state === "accepted").length,
    rejected: offers.filter((o) => o.state === "rejected" || o.state === "passed").length,
    expired: offers.filter((o) => o.state === "timeout").length,
    avgResponseMin: mins.length ? Math.round((mins.reduce((a, b) => a + b, 0) / mins.length) * 10) / 10 : null,
    rescued: mine.filter((c) => c.status === "rescued" || c.status === "closed").length,
    active: mine.filter((c) => c.status !== "rescued" && c.status !== "closed").length,
  };
}
