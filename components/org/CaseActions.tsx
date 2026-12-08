"use client";

import { applyAction, type OrgAction } from "@/lib/store";
import { statusRank, type Case } from "@/lib/types";

const ACTIONS: { action: OrgAction; label: string; style: string }[] = [
  { action: "accept", label: "Accept", style: "bg-emerald-700 text-white" },
  { action: "decline", label: "Decline", style: "bg-white text-red-800 border border-red-700" },
  { action: "reassign", label: "Reassign", style: "bg-white text-stone-900 border border-stone-500" },
];

export default function CaseActions({ c, large }: { c: Case; large?: boolean }) {
  const closed = statusRank(c.status) >= 6;
  return (
    <div className="flex gap-1.5">
      {ACTIONS.map(({ action, label, style }) => {
        const current =
          (action === "accept" && c.status === "accepted") || (action === "decline" && c.status === "declined");
        return (
          <button
            key={action}
            disabled={closed || current}
            onClick={() => applyAction(c.id, action)}
            className={`rounded-md font-bold disabled:opacity-40 ${style} ${
              large ? "px-5 py-2.5 text-base" : "px-3 py-1.5 text-xs"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
