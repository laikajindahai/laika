"use client";

import { useEffect, useRef, useState } from "react";
import { useVoiceField } from "@/lib/useSpeech";
import { precheckPhoto } from "@/lib/ai/gate";
import { Camera, Send } from "lucide-react";
import DemoBadge from "@/components/DemoBadge";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import Icon from "@/components/ui/Icon";
import { Input } from "@/components/ui/Field";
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
    chips: ["Use my location", "Near a main road", "On the highway"],
  },
  {
    key: "movement",
    question: "Is it moving, or in danger?",
    chips: ["Moving", "Not moving", "In danger from traffic", "Not sure"],
  },
];

const LOCATION_CHIP = "Use my location";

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
      <div className="flex items-center justify-between rounded-md border border-line bg-surface px-4 py-3">
        <span className="text-sm font-medium">Rescue assistant</span>
        <DemoBadge note="Scripted, no account" />
      </div>

      <div className="flex flex-col gap-2" aria-live="polite">
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`max-w-[88%] rounded-md border px-4 py-3 text-base ${
              m.from === "bot" ? "self-start border-line bg-surface" : "self-end border-line-strong bg-raised"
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
              <Chip key={c} onClick={() => chip(c)}>
                {c}
              </Chip>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              reply(input);
            }}
            className="flex items-center gap-2"
          >
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your answer" aria-label="Your answer" className="min-w-0 flex-1" />
            <MicButton v={voice} label="Answer by voice" />
            <Button type="submit" variant="primary" disabled={!input.trim()} icon={<Icon as={Send} />} aria-label="Send answer">
              Send
            </Button>
          </form>
          <VoicePanel v={voice} lang={lang} onLang={onLang} />
        </div>
      )}

      {done && (
        <div className="flex flex-col gap-3">
          <dl className="rounded-md border border-line bg-surface p-4 text-sm">
            <dt className="text-muted">Animal</dt>
            <dd className="mb-2">{answers.animal}</dd>
            <dt className="text-muted">What happened</dt>
            <dd className="mb-2">{answers.happened}</dd>
            <dt className="text-muted">Where</dt>
            <dd className="mb-2">{answers.where}</dd>
            <dt className="text-muted">Moving or in danger</dt>
            <dd>{answers.movement}</dd>
          </dl>
          <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-surface p-4 text-center text-sm transition-colors duration-150 hover:border-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg">
            <Icon as={Camera} />
            {file ? file.name : "Add a photo (optional)"}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && precheckPhoto(f)) return; // not an image, or too large: ignored before any model call
                setFile(f);
              }} />
          </label>
          <Button type="button" variant="primary" onClick={submit} block className="min-h-14 text-base">
            Submit report
          </Button>
        </div>
      )}
    </div>
  );
}
