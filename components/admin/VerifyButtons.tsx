"use client";

import { setVerificationDecision } from "@/lib/store";
import type { Case } from "@/lib/types";
import Button from "@/components/ui/Button";

// Human overrides of the silent verification score (PRD 9.2).
export default function VerifyButtons({ c }: { c: Case; large?: boolean }) {
  const decided = c.verification?.decision?.decision;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setVerificationDecision(c.id, "genuine")} disabled={decided === "genuine"}>
        Mark genuine
      </Button>
      <Button variant="danger" onClick={() => setVerificationDecision(c.id, "fake")} disabled={decided === "fake"}>
        Flag as fake
      </Button>
    </div>
  );
}
