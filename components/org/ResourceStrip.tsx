import type { Plan } from "@/lib/allocator";

// One slim strip: how stretched the team is right now.
export default function ResourceStrip({ activeCases, plan }: { activeCases: number; plan: Plan | null }) {
  const free = plan?.free.length ?? 0;
  const busy = plan?.busy.length ?? 0;
  const items = [
    { label: "Active cases", value: String(activeCases) },
    { label: "Rescuers free / busy", value: plan ? `${free} / ${busy}` : "–" },
    { label: "Kennels free", value: plan ? String(plan.kennelsFree) : "–" },
    { label: "Cases waiting", value: plan ? String(plan.waiting.length) : "–", warn: (plan?.waiting.length ?? 0) > 0 },
  ];
  return (
    <div className="grid grid-cols-2 divide-stone-200 rounded-xl border border-stone-200 bg-white sm:grid-cols-4 sm:divide-x">
      {items.map((i) => (
        <div key={i.label} className="px-4 py-3">
          <p className={`text-xl font-extrabold ${i.warn ? "text-amber-700" : ""}`}>{i.value}</p>
          <p className="text-xs text-stone-500">{i.label}</p>
        </div>
      ))}
    </div>
  );
}
