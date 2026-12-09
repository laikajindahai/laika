// Anything simulated is labeled Demo (BUILD_PLAN). Thin and muted.
export default function DemoBadge({ note }: { note?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span className="rounded-full border border-line-strong px-2 py-0.5 text-muted">Demo</span>
      {note && <span className="text-muted">{note}</span>}
    </span>
  );
}
