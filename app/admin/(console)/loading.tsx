import Skeleton from "@/components/ui/Skeleton";

// Shown while a page in the admin area loads. Same outer width and padding as the pages, so nothing shifts.
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-6">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-[28rem] w-full" />
    </div>
  );
}
