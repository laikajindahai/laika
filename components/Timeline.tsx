import type { TimelineEvent } from "@/lib/types";

// Vertical status timeline. Citizens never see internal detail (offers, merge scores). `showBy` adds
// who did each step (admin and organization views). The latest step is marked.
export default function Timeline({ events, showInternal, showBy }: { events: TimelineEvent[]; showInternal?: boolean; showBy?: boolean }) {
  const shown = events.filter((e) => showInternal || !e.internal).sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ol className="space-y-4 border-l border-line-strong pl-4">
      {shown.map((t, i) => {
        const last = i === shown.length - 1;
        return (
          <li key={`${t.at}-${i}`} className="relative text-sm">
            <span className={`absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ${last ? "bg-fg" : t.internal ? "bg-line-strong" : "bg-muted"}`} />
            <p className={t.internal ? "text-muted" : last ? "text-fg" : "text-fg/80"}>{t.event}</p>
            <p className="tnum text-xs text-muted">
              {new Date(t.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              {showBy && t.by ? ` · ${t.by}` : ""}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
