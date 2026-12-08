"use client";

import { SPEECH_LANGS, type Speech } from "@/lib/useSpeech";

// Round mic button. Hidden when the browser has no speech recognition.
export function MicButton({ v, label = "Describe by voice" }: { v: Speech; label?: string }) {
  if (!v.supported) return null;
  return (
    <button
      type="button"
      onClick={v.listening ? v.stop : v.start}
      aria-label={v.listening ? "Stop recording" : label}
      aria-pressed={v.listening}
      className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-stone-950 text-2xl ${
        v.listening ? "bg-red-600 text-white" : "bg-white"
      }`}
    >
      {v.listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-500 opacity-50" />}
      <span className="relative">🎤</span>
    </button>
  );
}

// Language picker, live transcript while recording, Stop button, and friendly messages.
export function VoicePanel({
  v,
  lang,
  onLang,
}: {
  v: Speech;
  lang: string;
  onLang: (code: string) => void;
}) {
  if (v.supported === null) return null;
  if (!v.supported) {
    return <p className="text-sm font-bold text-stone-700">Voice isn&apos;t supported in this browser. Please type.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm font-bold">
        🎤 Voice language
        <select
          value={lang}
          onChange={(e) => onLang(e.target.value)}
          disabled={v.listening}
          className="rounded-xl border-2 border-stone-500 bg-white px-3 py-2 text-base"
        >
          {SPEECH_LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </label>

      {v.listening && (
        <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-3" role="status">
          <p className="flex items-center gap-2 font-extrabold text-red-800">
            <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" />
            Listening…
          </p>
          <p className="mt-1 min-h-6 text-base text-stone-900">{v.live || "Speak now."}</p>
          <button
            type="button"
            onClick={v.stop}
            className="mt-2 w-full rounded-xl bg-red-700 py-3 text-lg font-extrabold text-white"
          >
            Stop
          </button>
        </div>
      )}

      {v.error && <p className="text-sm font-bold text-red-800">{v.error}</p>}
    </div>
  );
}
