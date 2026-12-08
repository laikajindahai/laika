import type { TimelineEvent } from "@/lib/types";

// Status timeline. Citizens never see internal detail (offers, merge scores). `showBy` adds who did
// each step (used by the admin and NGO views).
export default function Timeline({
  events,
  showInternal,
  showBy,
}: {
  events: TimelineEvent[];
  showInternal?: boolean;
  showBy?: boolean;
}) {
  const shown = events
    .filter((e) => showInternal || !e.internal)
    .sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ol className="space-y-2 border-l-2 border-stone-300 pl-4">
      {shown.map((t, i) => (
        <li key={`${t.at}-${i}`} className="relative text-sm">
          <span
            className={`absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full ${t.internal ? "bg-stone-400" : "bg-stone-950"}`}
          />
          <p className={t.internal ? "text-stone-600" : "font-semibold"}>{t.event}</p>
          <p className="text-xs text-stone-500">
            {new Date(t.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            {showBy && t.by ? ` · ${t.by}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
