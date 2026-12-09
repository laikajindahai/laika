import type { LucideIcon } from "lucide-react";

// The one icon wrapper: lucide, 16px, stroke 1.5. Decorative by default.
export default function Icon({ as: I, size = 20, className }: { as: LucideIcon; size?: number; className?: string }) {
  return <I size={size} strokeWidth={1.75} aria-hidden className={className} />;
}
