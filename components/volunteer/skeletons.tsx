import Skeleton from "@/components/ui/Skeleton";

// Same footprint as the volunteer home: header card, task card, history.
export function VolunteerSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Skeleton className="h-[76px] w-full" />
      <Skeleton className="h-80 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
