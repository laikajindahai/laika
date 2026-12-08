import { Suspense } from "react";
import AdminCaseDetail from "@/components/admin/AdminCaseDetail";

// Params are runtime data under Cache Components, so they are awaited inside Suspense.
export default function Page({ params }: PageProps<"/admin/case/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-stone-600">Loading…</p>}>
      {params.then(({ id }) => (
        <AdminCaseDetail id={id} />
      ))}
    </Suspense>
  );
}
