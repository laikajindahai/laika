import { useMemo } from "react";
import type { Audience } from "./notifications";
import { ngoSession, volunteerSession } from "./session";
import { useMyCaseIds } from "./useMyCaseIds";

// Who a dashboard's notifications are for: the citizen's own case ids, the logged-in NGO or volunteer,
// or nothing for the admin (who sees the platform-level ones).
export function useScope(audience: Audience): string[] | undefined {
  const myCases = useMyCaseIds();
  const ngo = ngoSession.use();
  const vol = volunteerSession.use();
  const orgId = ngo?.orgId;
  const volunteerId = vol?.volunteerId;
  return useMemo(() => {
    if (audience === "citizen") return myCases;
    if (audience === "ngo") return orgId ? [orgId] : [];
    if (audience === "volunteer") return volunteerId ? [volunteerId] : [];
    return undefined;
  }, [audience, myCases, orgId, volunteerId]);
}

export const NOTIFICATIONS_HREF: Record<Audience, string> = {
  citizen: "/notifications",
  ngo: "/org/notifications",
  volunteer: "/volunteer/notifications",
  admin: "/admin/notifications",
};
