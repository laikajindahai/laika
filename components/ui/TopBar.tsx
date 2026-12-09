import type { ReactNode } from "react";

// Sticky top bar inside the content column. Title on the left, actions on the right.
export default function TopBar({ title, children }: { title?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-safe sticky top-0 z-20 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-bg px-4 py-2 md:px-6">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">{title}</div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </header>
  );
}
