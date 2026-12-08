import { Suspense } from "react";
import TrackView from "@/components/citizen/TrackView";

// Params are runtime data under Cache Components, so they are awaited inside Suspense.
export default function TrackPage({ params }: PageProps<"/track/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<p className="p-5">Loading…</p>}>
        {params.then(({ id }) => (
          <TrackView id={id} />
        ))}
      </Suspense>
    </main>
  );
}
