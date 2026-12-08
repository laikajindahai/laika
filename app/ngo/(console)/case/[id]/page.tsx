import { Suspense } from "react";
import NgoCaseDetail from "@/components/ngo/NgoCaseDetail";

// Params are runtime data under Cache Components, so they are awaited inside Suspense.
export default function Page({ params }: PageProps<"/ngo/case/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-stone-600">Loading…</p>}>
      {params.then(({ id }) => (
        <NgoCaseDetail id={id} />
      ))}
    </Suspense>
  );
}
