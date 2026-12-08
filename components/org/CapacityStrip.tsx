import { kennels, volunteers } from "@/lib/capacity";

export default function CapacityStrip({ activeCases }: { activeCases: number }) {
  const total = kennels.reduce((n, k) => n + k.total, 0);
  const free = total - kennels.reduce((n, k) => n + k.used, 0);
  const items = [
    { label: "Active cases", value: String(activeCases) },
    { label: "Kennels free", value: `${free} / ${total}` },
    { label: "Volunteers on shift", value: `${volunteers.onShift} / ${volunteers.total}` },
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-stone-200 rounded-xl border border-stone-200 bg-white">
      {items.map((i) => (
        <div key={i.label} className="px-4 py-3">
          <p className="text-xl font-extrabold">{i.value}</p>
          <p className="text-xs text-stone-500">{i.label}</p>
        </div>
      ))}
    </div>
  );
}
