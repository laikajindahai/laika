import Skeleton, { SkeletonList } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5">
      <Skeleton className="h-11 w-24" />
      <Skeleton className="h-14 w-full" />
      <SkeletonList rows={5} />
    </main>
  );
}
