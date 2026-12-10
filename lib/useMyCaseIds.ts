import { useMemo } from "react";
import { useStore } from "./store";

// The citizen's own case ids. The server sends a citizen only their own cases (this device's reports and
// the tracking links it holds), so every case in the citizen's copy is theirs.
export function useMyCaseIds(): string[] {
  const data = useStore();
  return useMemo(() => (data ? data.cases.map((c) => c.id) : []), [data]);
}
