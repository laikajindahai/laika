"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { sendMessage } from "@/lib/chat";
import { useMessages } from "@/lib/messages";
import { formatAgo, useNow } from "@/lib/useNow";
import DemoBadge from "@/components/DemoBadge";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { Input } from "@/components/ui/Field";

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
              className={`max-w-[90%] rounded-md border p-3 text-sm ${m.from === me ? "ml-auto border-line-strong bg-raised" : "border-line bg-surface"}`}
            >
              <span className="font-medium">{m.from === me ? "You" : m.name}:</span> {m.text}
              <span className="tnum block text-xs text-muted">{formatAgo(m.createdAt, now)}</span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          aria-label="Message"
          className={`min-w-0 flex-1 ${compact ? "min-h-10" : ""}`}
        />
        <Button type="submit" variant="primary" disabled={!text.trim()} icon={<Icon as={Send} />} aria-label="Send message">
          Send
        </Button>
      </form>
    </div>
  );
}
