"use client";

import { useStore } from "@/lib/store";
import Skeleton from "@/components/ui/Skeleton";
import ReviewQueues from "./ReviewQueues";
import { reviewQueues } from "./queues";

// Cases that need a person: unaccepted, low-confidence triage, suspicious reports and possible duplicates.
export default function ReviewPage() {
  const data = useStore();
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 md:px-6">
      <h1 className="text-xl">Review</h1>
      {data ? (
        <ReviewQueues orgs={data.orgs} {...reviewQueues(data.cases)} />
      ) : (
        <div role="status" aria-label="Loading" className="flex flex-col gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      )}
    </div>
  );
}
