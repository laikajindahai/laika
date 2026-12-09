import type { Plan } from "@/lib/allocator";

// The platform-wide resource view: how stretched the whole network is right now. Secondary, so the
// Overview keeps it behind a collapsed section.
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
    { label: "Offered, no organization yet", value: String(waitingForNgo) },
    { label: "Unaccepted", value: String(unaccepted) },
    { label: "Volunteers free / busy", value: plan ? `${plan.free.length} / ${plan.busy.length}` : "–" },
    { label: "Kennels free", value: plan ? String(plan.kennelsFree) : "–" },
    { label: "Waiting for a volunteer", value: plan ? String(plan.waiting.length) : "–" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
      {items.map((i) => (
        <div key={i.label} className="bg-surface px-3 py-2.5">
          <dd className="tnum text-base text-fg">{i.value}</dd>
          <dt className="text-xs text-muted">{i.label}</dt>
        </div>
      ))}
    </dl>
  );
}
