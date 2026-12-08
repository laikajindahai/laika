import { useMemo } from "react";
import { useMyReports } from "./myReports";
import { useStore } from "./store";

// Case ids behind this device's reports ("myReports" holds report ids; a merged report points
// at the existing case).
export function useMyCaseIds(): string[] {
  const reportIds = useMyReports();
  const data = useStore();
  return useMemo(() => {
    if (!data) return [];
    const ids = new Set<string>();
    for (const rid of reportIds) {
      const c = data.cases.find((x) => x.reportIds.includes(rid));
      if (c) ids.add(c.id);
    }
    return [...ids];
  }, [reportIds, data]);
}
