import { Suspense } from "react";
import NgoCaseDetail from "@/components/ngo/NgoCaseDetail";
import { CaseSkeleton } from "@/components/ngo/skeletons";

// Params are runtime data under Cache Components, so they are awaited inside Suspense.
export default function Page({ params }: PageProps<"/org/case/[id]">) {
  return (
    <Suspense fallback={<CaseSkeleton />}>
      {params.then(({ id }) => (
        <NgoCaseDetail id={id} />
      ))}
    </Suspense>
  );
}
