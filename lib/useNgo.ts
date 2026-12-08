import { ngoSession } from "./session";
import { useStore } from "./store";

// The logged-in NGO and the shared data. `org` is null until the store has loaded or if nobody is
// logged in. An NGO dashboard only ever shows what this org owns: offers sent to it, cases it
// accepted, and its own volunteers.
export function useNgo() {
  const session = ngoSession.use();
  const data = useStore();
  const org = data?.orgs.find((o) => o.id === session?.orgId) ?? null;
  return { data, session, org };
}
