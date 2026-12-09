import type { HTMLAttributes } from "react";
import { cn } from "./cn";

// A surface with a 1px border. No shadow, no blur, 8px radius.
export default function Card({ className, raised, ...rest }: HTMLAttributes<HTMLDivElement> & { raised?: boolean }) {
  return <div className={cn("rounded-md border border-line p-4", raised ? "bg-raised" : "bg-surface", className)} {...rest} />;
}

export function SectionTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cn("text-xs font-medium uppercase tracking-wide text-muted", className)}>{children}</h2>;
}
