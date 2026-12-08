"use client";

import { useEffect, useState } from "react";
import DemoBadge from "@/components/DemoBadge";

const SCRIPT: { from: "me" | "ai"; text: string }[] = [
  {
    from: "me",
    text: "🎤 Voice note (0:08): “Illi nayi ge accident aagide, raktha barta ide.” (Dog hit here, bleeding)",
  },
  { from: "me", text: "📷 Photo" },
  { from: "me", text: "📍 Location pin: Silk Board Junction" },
  { from: "ai", text: "Got it. This looks serious. Marking it CRITICAL and finding a rescuer now." },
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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <div className="flex items-center justify-between bg-emerald-700 p-4 text-white">
        <p className="font-bold">PawAlert Rescue</p>
        <DemoBadge />
      </div>
      <p className="bg-amber-50 px-4 py-1.5 text-xs text-amber-800">
        Scripted demo. No real WhatsApp connection.
      </p>
      <div className="flex flex-1 flex-col gap-2 bg-[#efeae2] p-4">
        {SCRIPT.slice(0, shown).map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] rounded-xl px-3 py-2 text-sm shadow-sm ${
              m.from === "me" ? "self-end bg-[#d9fdd3]" : "self-start bg-white"
            }`}
          >
            {m.text}
          </div>
        ))}
        {shown < SCRIPT.length && (
          <div className="self-start rounded-xl bg-white px-3 py-2 text-sm text-stone-400">typing…</div>
        )}
      </div>
    </main>
  );
}
