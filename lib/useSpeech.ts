import { useCallback, useEffect, useRef, useState } from "react";
import { useIsClient } from "./useIsClient";

// Browser speech-to-text (Web Speech API). Free, no keys. Client-only: nothing here runs on the
// server, and the recognizer is stopped when the component unmounts.

export const SPEECH_LANGS = [
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi" },
  { code: "kn-IN", label: "Kannada" },
] as const;

interface RecResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecResult };
}
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerCtor = new () => Recognizer;

function getCtor(): RecognizerCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function friendly(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Allow it in your browser settings, or type instead.";
    case "no-speech":
      return "I did not hear anything. Tap the mic and try again.";
    case "audio-capture":
      return "No microphone was found. Please type instead.";
    case "network":
      return "Voice needs an internet connection in this browser. Please type instead.";
    case "language-not-supported":
      return "This browser cannot listen in that language. Pick another or type.";
    default:
      return "Voice did not work. Please type instead.";
  }
}

export interface Speech {
  supported: boolean | null; // null until the browser has been checked (after mount)
  listening: boolean;
  live: string; // transcript so far in this session
  error: string;
  start: () => void;
  stop: () => void;
}

export function useSpeech(lang: string, onText: (transcript: string) => void): Speech {
  const isClient = useIsClient();
  const supported: boolean | null = isClient ? getCtor() !== null : null;
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognizer | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  });

  useEffect(() => {
    return () => {
      const r = rec.current;
      if (r) {
        r.onresult = r.onerror = r.onend = null;
        r.abort();
      }
      rec.current = null;
    };
  }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += `${res[0].transcript} `;
        else interim += res[0].transcript;
      }
      const full = (finalText + interim).trim();
      setLive(full);
      onTextRef.current(full);
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(friendly(e.error));
      setListening(false);
    };
    r.onend = () => setListening(false);
    setError("");
    setLive("");
    try {
      r.start();
      rec.current = r;
      setListening(true);
    } catch {
      setError("Could not start the microphone. Please try again.");
    }
  }, [lang]);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  return { supported, listening, live, error, start, stop };
}

// Speech that fills a text field. The words spoken are added after whatever was already typed,
// and the field stays editable.
export function useVoiceField(lang: string, getValue: () => string, setValue: (v: string) => void): Speech {
  const base = useRef("");
  const speech = useSpeech(lang, (t) => setValue(base.current ? `${base.current} ${t}` : t));
  const start = () => {
    base.current = getValue().trim();
    speech.start();
  };
  return { ...speech, start };
}
