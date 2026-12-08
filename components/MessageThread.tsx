"use client";

import { useState } from "react";
import { sendMessage } from "@/lib/chat";
import { useMessages } from "@/lib/messages";
import { formatAgo, useNow } from "@/lib/useNow";
import DemoBadge from "@/components/DemoBadge";

// A short message thread on a case. The citizen sees it on the tracker, the volunteer on their task.
export default function MessageThread({
  caseId,
  me,
  name,
  placeholder,
  compact,
}: {
  caseId: string;
  me: "citizen" | "volunteer";
  name: string;
  placeholder: string;
  compact?: boolean;
}) {
  const [text, setText] = useState("");
  const messages = useMessages(caseId);
  const now = useNow(30_000);

  function send() {
    if (!text.trim()) return;
    sendMessage(caseId, me, name, text);
    setText("");
  }

  const field = compact
    ? "rounded-lg border border-stone-300 bg-white p-2.5 text-sm"
    : "rounded-xl border-2 border-stone-500 bg-white p-3";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <DemoBadge note="Messages stay in this browser" />
      </div>
      {messages.length > 0 && (
        <ul className="mb-3 space-y-2">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`max-w-[90%] rounded-xl p-3 text-sm ${
                m.from === me ? "ml-auto bg-emerald-50" : "bg-stone-100"
              }`}
            >
              <span className="font-bold">{m.from === me ? "You" : m.name}:</span> {m.text}
              <span className="block text-xs text-stone-500">{formatAgo(m.createdAt, now)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={placeholder}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button
          onClick={send}
          disabled={!text.trim()}
          className="rounded-xl bg-stone-950 px-5 font-bold text-white disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  );
}
