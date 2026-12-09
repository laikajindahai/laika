import type { Plan } from "@/lib/allocator";

// The platform-wide resource view: how stretched the whole network is right now.
export default function ResourceStrip({
  activeCases,
  plan,
  waitingForNgo,
  unaccepted,
}: {
  activeCases: number;
  plan: Plan | null;
  waitingForNgo: number; // offered to NGOs, no answer yet
  unaccepted: number;
}) {
  const items = [
    { label: "Active cases", value: String(activeCases) },
    { label: "Offered, no organization yet", value: String(waitingForNgo), warn: waitingForNgo > 0 },
    { label: "Unaccepted", value: String(unaccepted), warn: unaccepted > 0 },
    { label: "Volunteers free / busy", value: plan ? `${plan.free.length} / ${plan.busy.length}` : "–" },
    { label: "Kennels free (all organizations)", value: plan ? String(plan.kennelsFree) : "–" },
    { label: "Waiting for a volunteer", value: plan ? String(plan.waiting.length) : "–", warn: (plan?.waiting.length ?? 0) > 0 },
  ];
  return (
    <div className="grid grid-cols-2 divide-stone-200 rounded-xl border border-stone-200 bg-white sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
      {items.map((i) => (
        <div key={i.label} className="px-4 py-3">
          <p className={`text-xl font-extrabold ${i.warn ? "text-amber-700" : ""}`}>{i.value}</p>
          <p className="text-xs text-stone-500">{i.label}</p>
        </div>
      ))}
    </div>
  );
}
