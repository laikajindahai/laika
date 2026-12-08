"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DemoBadge from "@/components/DemoBadge";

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
const BARS = 24;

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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 bg-stone-900 p-5 text-white">
      <div className="flex items-center justify-between">
        <DemoBadge note="Scripted call, no real telephony" />
        <span className="font-mono text-sm">{fmt(secs)}</span>
      </div>
      <div className="text-center">
        <p className="text-xl font-bold">PawAlert Rescue Line</p>
        <p className="text-sm text-stone-400">AI voice agent · connected</p>
      </div>
      <div className="flex h-20 items-center justify-center gap-1" aria-hidden>
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            className="h-full w-1.5 origin-center rounded-full bg-emerald-400"
            style={{
              animation: `bar ${0.5 + (i % 5) * 0.12}s ease-in-out ${(i % 7) * 0.06}s infinite`,
            }}
          />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-auto rounded-2xl bg-stone-800 p-3 text-sm">
        {TRANSCRIPT.slice(0, lines).map((l, i) => (
          <p key={i}>
            <span
              className={l.who === "Agent" ? "font-bold text-emerald-400" : "font-bold text-sky-300"}
            >
              {l.who}:
            </span>{" "}
            {l.text}
          </p>
        ))}
      </div>
      {finished && (
        <Link
          href="/"
          className="rounded-2xl bg-emerald-500 p-4 text-center font-bold text-stone-950"
        >
          Case created from your call. Back home
        </Link>
      )}
    </main>
  );
}
