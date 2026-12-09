"use client";

import { Mic, Square } from "lucide-react";
import { SPEECH_LANGS, type Speech } from "@/lib/useSpeech";
import Icon from "@/components/ui/Icon";
import { Select } from "@/components/ui/Field";
import { Dot } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";

// Voice button. Optional: hidden when the browser has no speech recognition.
export function MicButton({ v, label = "Describe by voice" }: { v: Speech; label?: string }) {
  if (!v.supported) return null;
  return (
    <button
      type="button"
      onClick={v.listening ? v.stop : v.start}
      aria-label={v.listening ? "Stop recording" : label}
      aria-pressed={v.listening}
      className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-md border px-3 text-sm transition-colors duration-150 ${
        v.listening ? "border-critical bg-critical/15 text-fg" : "border-line-strong bg-surface text-fg hover:border-muted"
      }`}
    >
      <Icon as={v.listening ? Square : Mic} />
      <span className="hidden sm:inline">{v.listening ? "Stop" : "Voice"}</span>
    </button>
  );
}

// Language picker, live transcript while recording, Stop button, and plain messages.
export function VoicePanel({ v, lang, onLang }: { v: Speech; lang: string; onLang: (code: string) => void }) {
  if (v.supported === null) return null;
  if (!v.supported) {
    return <p className="text-sm text-muted">Voice is not supported in this browser. Please type.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm text-muted">
        Voice language
        <Select value={lang} onChange={(e) => onLang(e.target.value)} disabled={v.listening} className="w-auto">
          {SPEECH_LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </Select>
      </label>

      {v.listening && (
        <div className="rounded-md border border-critical bg-surface p-3" role="status">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Dot tone="critical" />
            Listening
          </p>
          <p className="mt-1 min-h-6 text-sm text-fg">{v.live || "Speak now."}</p>
          <Button onClick={v.stop} block className="mt-2">
            Stop
          </Button>
        </div>
      )}

      {v.error && (
        <p role="alert" className="text-sm text-fg">
          {v.error}
        </p>
      )}
    </div>
  );
}
