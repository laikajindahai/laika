"use client";

import { setStatus } from "@/lib/store";
import type { Case, CaseStatus } from "@/lib/types";

const STEPS: { label: string; status: CaseStatus; event: string; from: CaseStatus[] }[] = [
  {
    label: "Mark arrived",
    status: "arrived",
    event: "Rescuer arrived at the location",
    from: ["rescuer_assigned", "on_the_way"],
  },
  {
    label: "Mark rescued",
    status: "rescued",
    event: "Animal rescued",
    from: ["rescuer_assigned", "on_the_way", "arrived"],
  },
  {
    label: "Close",
    status: "closed",
    event: "Case closed",
    from: ["received", "triaged", "dispatching", "accepted", "reassigned", "request_sent", "rescuer_assigned", "on_the_way", "arrived", "rescued", "declined"],
  },
];

export default function PipelineButtons({ c }: { c: Case }) {
  return (
    <div className="flex flex-wrap gap-2">
      {STEPS.map((s) => (
        <button
          key={s.status}
          disabled={!s.from.includes(c.status)}
          onClick={() => setStatus(c.id, s.status, s.event)}
          className="rounded-md border border-stone-400 bg-white px-4 py-2 text-sm font-bold hover:bg-stone-100 disabled:opacity-40"
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
