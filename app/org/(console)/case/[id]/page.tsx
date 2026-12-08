import { Suspense } from "react";
import CaseDetail from "@/components/org/CaseDetail";

// Cache Components: params are runtime data, so they are awaited inside a Suspense boundary.
export default function Page({ params }: PageProps<"/org/case/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1">
      <Suspense fallback={<p className="p-6 text-stone-600">Loading…</p>}>
        {params.then(({ id }) => (
          <CaseDetail id={id} />
        ))}
      </Suspense>
    </main>
  );
}
