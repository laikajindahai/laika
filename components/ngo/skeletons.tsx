import Skeleton, { SkeletonList } from "@/components/ui/Skeleton";

const WRAP = "mx-auto w-full max-w-5xl px-4 py-6 md:px-6";

// Stand-ins sized like the real pages, so nothing shifts when the data arrives.
export function DashboardSkeleton() {
  return (
    <div className={WRAP}>
      <Skeleton className="h-7 w-48" />
      <Skeleton className="mt-6 h-[72px] w-full" />
      <Skeleton className="mt-6 h-11 w-full" />
      <SkeletonList rows={3} className="mt-4" />
    </div>
  );
}

export function ListPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
      <Skeleton className="h-7 w-48" />
      <SkeletonList rows={4} className="mt-6" />
    </div>
  );
}

export function CaseSkeleton() {
  return (
    <div className={WRAP}>
      <Skeleton className="h-11 w-24" />
      <Skeleton className="mt-2 h-8 w-64" />
      <Skeleton className="mt-4 h-28 w-full" />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Skeleton className="h-96 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    </div>
  );
}
