import type { Urgency } from "@/lib/types";

const STYLES: Record<Urgency, string> = {
  CRITICAL: "bg-red-700 text-white",
  HIGH: "bg-orange-600 text-white",
  WATCH: "bg-sky-800 text-white",
  LOW: "bg-stone-700 text-white",
};

export default function UrgencyChip({ urgency, big }: { urgency: Urgency; big?: boolean }) {
  return (
    <span
      className={`inline-block rounded-full font-extrabold ${STYLES[urgency]} ${
        big ? "px-5 py-2 text-2xl" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      {urgency}
    </span>
  );
}
