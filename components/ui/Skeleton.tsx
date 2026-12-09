import { cn } from "./cn";

// A still placeholder block that reserves space. Deliberately not animated.
export default function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("rounded-md bg-raised", className)} />;
}

export function SkeletonList({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("flex flex-col gap-3", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
