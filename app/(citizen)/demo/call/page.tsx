"use client";

import { useEffect, useState } from "react";
import DemoBadge from "@/components/DemoBadge";
import BackButton from "@/components/ui/BackButton";
import { LinkButton } from "@/components/ui/Button";
import { Dot } from "@/components/ui/Badge";

const TRANSCRIPT: { who: "Agent" | "Caller"; text: string }[] = [
  { who: "Agent", text: "PawAlert rescue line. What is happening, and where are you?" },
  { who: "Caller", text: "A dog was hit by a car near Silk Board. It is bleeding and cannot stand." },
  { who: "Agent", text: "Understood. Are you safe, and is it in the traffic lane?" },
  { who: "Caller", text: "Yes, it is on the road." },
  {
    who: "Agent",
    text: "Please do not touch its head. Press a clean cloth on the bleeding. I am sending a rescuer now.",
  },
];

function fmt(s: number) {
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export default function CallDemo() {
  const [secs, setSecs] = useState(0);
  const [lines, setLines] = useState(1);
  const finished = lines >= TRANSCRIPT.length;

  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (finished) return;
    const t = setTimeout(() => setLines((n) => n + 1), 2200);
    return () => clearTimeout(t);
  }, [lines, finished]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-5 pb-safe">
      <BackButton fallback="/" label="Home" />
      <div className="flex items-center justify-between">
        <DemoBadge note="Scripted call, no real telephony" />
        <span className="tnum text-sm text-muted">{fmt(secs)}</span>
      </div>
      <div>
        <h1 className="text-xl font-medium">PawAlert rescue line</h1>
        <p className="flex items-center gap-2 text-sm text-muted">
          <Dot tone="success" />
          Connected
        </p>
      </div>
      <ul className="flex min-h-64 flex-1 flex-col gap-3 rounded-md border border-line bg-surface p-4 text-sm" aria-live="polite">
        {TRANSCRIPT.slice(0, lines).map((l, i) => (
          <li key={i}>
            <span className="text-muted">{l.who}</span>
            <p>{l.text}</p>
          </li>
        ))}
      </ul>
      {finished && (
        <LinkButton href="/" variant="primary" block>
          Case created from your call. Back home
        </LinkButton>
      )}
    </main>
  );
}
