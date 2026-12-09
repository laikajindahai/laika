import type { ReactNode } from "react";

// One line and at most one action.
export default function EmptyState({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-line-strong px-4 py-10 text-center">
      <p className="text-sm text-muted">{title}</p>
      {action}
    </div>
  );
}
