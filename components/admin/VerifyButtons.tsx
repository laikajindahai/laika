"use client";

import { setVerificationDecision } from "@/lib/store";
import type { Case } from "@/lib/types";

// Human overrides of the silent verification score (PRD 9.2).
export default function VerifyButtons({ c, large }: { c: Case; large?: boolean }) {
  const decided = c.verification?.decision?.decision;
  const size = large ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs";
  return (
    <div className="flex gap-1.5">
      <button
        onClick={() => setVerificationDecision(c.id, "genuine")}
        disabled={decided === "genuine"}
        className={`rounded-md border border-emerald-700 bg-white font-bold text-emerald-900 disabled:opacity-40 ${size}`}
      >
        Mark genuine
      </button>
      <button
        onClick={() => setVerificationDecision(c.id, "fake")}
        disabled={decided === "fake"}
        className={`rounded-md border border-red-700 bg-white font-bold text-red-800 disabled:opacity-40 ${size}`}
      >
        Flag as fake
      </button>
    </div>
  );
}
