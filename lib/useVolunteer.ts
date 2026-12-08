import { volunteerSession } from "./session";
import { useStore } from "./store";

// The logged-in volunteer and the shared data. A volunteer only ever works with their own task.
export function useVolunteer() {
  const session = volunteerSession.use();
  const data = useStore();
  const me = data?.volunteers.find((v) => v.id === session?.volunteerId) ?? null;
  const org = data?.orgs.find((o) => o.id === me?.orgId) ?? null;
  return { data, session, me, org };
}
