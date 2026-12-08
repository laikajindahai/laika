export default function DemoBadge({ note }: { note?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span className="rounded-full bg-amber-400 px-2 py-0.5 font-bold uppercase tracking-wide text-amber-950">
        Demo
      </span>
      {note && <span className="text-stone-500">{note}</span>}
    </span>
  );
}
