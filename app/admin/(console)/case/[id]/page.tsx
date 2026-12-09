import { Suspense } from "react";
import AdminCaseDetail, { CaseDetailSkeleton } from "@/components/admin/AdminCaseDetail";

// Params are runtime data under Cache Components, so they are awaited inside Suspense.
export default function Page({ params }: PageProps<"/admin/case/[id]">) {
  return (
    <Suspense fallback={<CaseDetailSkeleton />}>
      {params.then(({ id }) => (
        <AdminCaseDetail id={id} />
      ))}
    </Suspense>
  );
}
