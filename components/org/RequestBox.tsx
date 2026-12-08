"use client";

import { useState } from "react";
import { getContact, getOrg } from "@/lib/contacts";
import { draftRequest } from "@/lib/request";
import { updateCase } from "@/lib/store";
import { statusRank, type Case, type Report } from "@/lib/types";
import DemoBadge from "@/components/DemoBadge";

export default function RequestBox({ c, report }: { c: Case; report?: Report }) {
  const [text, setText] = useState(() => draftRequest(c, report));
  const [copied, setCopied] = useState(false);
  const sent = Boolean(c.requestSentAt);
  const contact = getContact(c.assignedContactId);
  const org = contact ? getOrg(contact.orgId) : undefined;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked: the text stays selectable in the box
    }
  }

  function send() {
    const keep = statusRank(c.status) >= 3;
    updateCase(
      c.id,
      { requestSentAt: new Date().toISOString(), ...(keep ? {} : { status: "request_sent" as const }) },
      `Request sent to ${org?.name ?? "matched service"} (simulated)`,
    );
  }

  return (
    <div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={11}
        className="w-full rounded-lg border border-stone-300 bg-stone-50 p-3 font-mono text-xs leading-relaxed"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button onClick={copy} className="rounded-md border border-stone-400 px-4 py-2 text-sm font-bold">
          {copied ? "Copied" : "Copy"}
        </button>
        <button
          onClick={send}
          disabled={sent}
          className="rounded-md bg-stone-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
        >
          {sent ? "Sent" : "Send"}
        </button>
        <DemoBadge note="Send is simulated, nothing leaves this app" />
      </div>
    </div>
  );
}
