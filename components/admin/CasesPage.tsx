"use client";

import { Suspense } from "react";
import { useStore } from "@/lib/store";
import Skeleton from "@/components/ui/Skeleton";
import CasesWorkspace from "./CasesWorkspace";

// Every case, newest first. Selecting a row opens the detail panel (?case=<id>).
export default function CasesPage() {
  const data = useStore();
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-6">
      <h1 className="text-xl">Cases</h1>
      {data ? (
        <Suspense fallback={<Skeleton className="h-[28rem] w-full" />}>
          <CasesWorkspace cases={data.cases} orgs={data.orgs} />
        </Suspense>
      ) : (
        <div role="status" aria-label="Loading">
          <Skeleton className="h-[28rem] w-full" />
        </div>
      )}
    </div>
  );
}
