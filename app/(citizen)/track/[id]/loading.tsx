import { TrackSkeleton } from "@/components/citizen/TrackView";

export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <TrackSkeleton />
    </main>
  );
}
