"use client";

import { useEffect, useState } from "react";
import { Camera, MapPin, Mic } from "lucide-react";
import DemoBadge from "@/components/DemoBadge";
import BackButton from "@/components/ui/BackButton";
import Icon from "@/components/ui/Icon";
import type { LucideIcon } from "lucide-react";

const SCRIPT: { from: "me" | "ai"; text: string; icon?: LucideIcon }[] = [
  {
    from: "me",
    icon: Mic,
    text: "Voice note (0:08): “Illi nayi ge accident aagide, raktha barta ide.” (Dog hit here, bleeding)",
  },
  { from: "me", icon: Camera, text: "Photo" },
  { from: "me", icon: MapPin, text: "Location pin: Silk Board Junction" },
  { from: "ai", text: "Got it. This looks serious. Finding a rescuer now." },
  {
    from: "ai",
    text: "Do not move the dog unless it is in traffic. Keep clear of its head. Press a clean cloth on the bleeding. No food or water.",
  },
  { from: "ai", text: "Is the dog in immediate danger from traffic?  [Yes]  [No]" },
  { from: "me", text: "Yes" },
  {
    from: "ai",
    text: "Ravi did not reply. Meena has accepted it. She arrives in about 12 minutes. Stay safe and keep your location shared.",
  },
];

export default function MessageDemo() {
  const [shown, setShown] = useState(1);

  useEffect(() => {
    if (shown >= SCRIPT.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 1500);
    return () => clearTimeout(t);
  }, [shown]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-safe">
      <BackButton fallback="/" label="Home" />
      <div className="flex items-center justify-between gap-3 py-2">
        <h1 className="text-base font-medium">PawAlert rescue</h1>
        <DemoBadge note="Scripted, no real WhatsApp connection" />
      </div>
      <ul className="flex min-h-64 flex-1 flex-col gap-2 rounded-md border border-line bg-surface p-4" aria-live="polite">
        {SCRIPT.slice(0, shown).map((m, i) => (
          <li
            key={i}
            className={`flex max-w-[85%] items-start gap-2 rounded-md border px-3 py-2 text-sm ${
              m.from === "me" ? "self-end border-line-strong bg-raised" : "self-start border-line bg-bg"
            }`}
          >
            {m.icon && (
              <span className="mt-0.5 text-muted">
                <Icon as={m.icon} />
              </span>
            )}
            {m.text}
          </li>
        ))}
        {shown < SCRIPT.length && <li className="self-start px-3 py-2 text-sm text-muted">typing</li>}
      </ul>
    </main>
  );
}
