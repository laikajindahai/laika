"use client";

import { useEffect, useRef, useState } from "react";
import { useVoiceField } from "@/lib/useSpeech";
import DemoBadge from "@/components/DemoBadge";
import { MicButton, VoicePanel } from "./Voice";

export type Movement = "moving" | "not_moving" | "danger" | "unsure";

export interface ChatData {
  description: string; // animal + what happened + where + movement, as plain sentences for triage
  landmark: string;
  point: { lat: number; lng: number } | null;
  file: File | null;
  movement: Movement;
}

interface Step {
  key: "animal" | "happened" | "where" | "movement";
  question: string;
  chips: string[];
}

// Scripted flow: one question at a time. No AI call.
const STEPS: Step[] = [
  { key: "animal", question: "What animal is it?", chips: ["Dog", "Cat", "Cow", "Bird", "Snake", "Other"] },
  {
    key: "happened",
    question: "What happened?",
    chips: ["Hit by a car", "Bleeding", "Limping", "Can't stand", "Stuck or trapped", "Looks sick", "Puppy or kitten alone"],
  },
  {
    key: "where",
    question: "Where is it? Share your location or type a landmark.",
    chips: ["📍 Use my location", "Near a main road", "On the highway"],
  },
  {
    key: "movement",
    question: "Is it moving, or in danger?",
    chips: ["Moving", "Not moving", "In danger from traffic", "Not sure"],
  },
];

const LOCATION_CHIP = "📍 Use my location";

function toMovement(text: string): Movement {
  const t = text.toLowerCase();
  if (/not moving|cannot|can't|unconscious|still|lying/.test(t)) return "not_moving";
  if (/danger|traffic|road|highway/.test(t)) return "danger";
  if (/moving|walking|running|standing/.test(t)) return "moving";
  return "unsure";
}

interface Msg {
  from: "bot" | "me";
  text: string;
}

export default function ChatIntake({
  lang,
  onLang,
  onSubmit,
}: {
  lang: string;
  onLang: (code: string) => void;
  onSubmit: (data: ChatData) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "bot", text: STEPS[0].question }]);
  const [step, setStep] = useState(0); // STEPS.length means finished
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [input, setInput] = useState("");
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const voice = useVoiceField(lang, () => input, setInput);
  const bottom = useRef<HTMLDivElement>(null);
  const done = step >= STEPS.length;

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, step]);

  function say(text: string) {
    setTimeout(() => setMsgs((m) => [...m, { from: "bot", text }]), 350);
  }

  function reply(text: string) {
    const value = text.trim();
    if (!value || done) return;
    voice.stop();
    const key = STEPS[step].key;
    setMsgs((m) => [...m, { from: "me", text: value }]);
    setAnswers((a) => ({ ...a, [key]: value }));
    setInput("");
    const next = step + 1;
    setStep(next);
    say(next < STEPS.length ? STEPS[next].question : "Thanks. Check the details below, then submit.");
  }

  function shareLocation() {
    if (!navigator.geolocation) {
      say("Location is not available here. Please type a landmark.");
      return;
    }
    setMsgs((m) => [...m, { from: "me", text: LOCATION_CHIP }]);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPoint({ lat: p.coords.latitude, lng: p.coords.longitude });
        setAnswers((a) => ({ ...a, where: "Shared my location" }));
        setStep(3);
        say(STEPS[3].question);
      },
      () => say("I could not get your location. Please type a landmark."),
      { timeout: 8000, enableHighAccuracy: true },
    );
  }

  function chip(text: string) {
    if (text === LOCATION_CHIP) shareLocation();
    else reply(text);
  }

  function submit() {
    const where = answers.where && answers.where !== "Shared my location" ? answers.where : "";
    const movement = toMovement(answers.movement ?? "");
    const move =
      movement === "not_moving" ? "It is not moving." : movement === "danger" ? "It is in danger from traffic." : movement === "moving" ? "It is moving." : "";
    const description = [answers.animal, answers.happened, where && `Location: ${where}`, move]
      .filter(Boolean)
      .join(". ");
    onSubmit({ description, landmark: where, point, file, movement });
  }

  return (
    <div className="flex flex-1 flex-col gap-3 p-5">
      <div className="flex items-center justify-between rounded-2xl bg-stone-950 px-4 py-3 text-white">
        <span className="font-extrabold">🐾 Rescue assistant</span>
        <DemoBadge note="" />
      </div>
      <p className="-mt-1 text-xs text-stone-600">Scripted demo assistant. No AI call, no account.</p>

      <div className="flex flex-col gap-2" aria-live="polite">
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`max-w-[88%] rounded-2xl px-4 py-3 text-lg ${
              m.from === "bot" ? "self-start border-2 border-stone-300 bg-white" : "self-end bg-stone-950 text-white"
            }`}
          >
            {m.text}
          </div>
        ))}
        <div ref={bottom} />
      </div>

      {!done && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {STEPS[step].chips.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => chip(c)}
                className="rounded-full border-2 border-stone-950 bg-white px-4 py-3 text-base font-extrabold"
              >
                {c}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              reply(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your answer"
              className="min-w-0 flex-1 rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
            />
            <MicButton v={voice} label="Answer by voice" />
            <button
              type="submit"
              disabled={!input.trim()}
              className="rounded-2xl bg-stone-950 px-5 py-4 text-lg font-extrabold text-white disabled:opacity-40"
            >
              Send
            </button>
          </form>
          <VoicePanel v={voice} lang={lang} onLang={onLang} />
        </div>
      )}

      {done && (
        <div className="flex flex-col gap-3">
          <dl className="rounded-2xl border-2 border-stone-400 bg-white p-4 text-base">
            <dt className="font-bold">Animal</dt>
            <dd className="mb-1">{answers.animal}</dd>
            <dt className="font-bold">What happened</dt>
            <dd className="mb-1">{answers.happened}</dd>
            <dt className="font-bold">Where</dt>
            <dd className="mb-1">{answers.where}</dd>
            <dt className="font-bold">Moving or in danger</dt>
            <dd>{answers.movement}</dd>
          </dl>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-4 border-dashed border-stone-500 bg-white p-4 text-center text-lg font-extrabold">
            📷 {file ? file.name : "Add a photo (optional)"}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <button
            type="button"
            onClick={submit}
            className="w-full rounded-2xl bg-red-700 p-5 text-xl font-extrabold text-white"
          >
            Submit report
          </button>
        </div>
      )}
    </div>
  );
}
