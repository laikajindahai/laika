import { createListStore } from "../localList";
import { scrubPii } from "./scrub";
import { getSettings } from "../settings";
import type { AiAssessResult, AiQuestions, AiReply } from "./schemas";

// Browser side of the AI helpers. Nothing here ever fails the report: every problem returns null and
// the app silently uses its static questions and rule-based triage.

const QUESTIONS_TIMEOUT_MS = 16000; // above the server deadline (15 s): the server retries an overloaded model, and a call cut short lets the photo through unchecked
const ASSESS_TIMEOUT_MS = 18000; // must exceed the server deadline (15 s), or the client gives up on a call that was about to succeed
const MAX_SIDE = 1024;

export interface AiStats {
  calls: number;
  ok: number;
  fallbacks: number;
}
const statsStore = createListStore<AiStats>("aiStats");
export const useAiStats = (): AiStats => statsStore.useList()[0] ?? { calls: 0, ok: 0, fallbacks: 0 };
function record(ok: boolean) {
  const cur = statsStore.read()[0] ?? { calls: 0, ok: 0, fallbacks: 0 };
  statsStore.write([{ calls: cur.calls + 1, ok: cur.ok + (ok ? 1 : 0), fallbacks: cur.fallbacks + (ok ? 0 : 1) }]);
}
export function resetAiStats(): void {
  statsStore.write([]);
}

export function aiEnabled(): boolean {
  return getSettings().useAi !== false;
}

// Resize to at most 1024 px on the long side and re-encode as JPEG at quality 0.8. The original file
// is kept for the case record; only this copy is sent.
export async function resizeForAi(file: File): Promise<{ mime: "image/jpeg"; data: string } | undefined> {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    // Raw base64 only: Gemini's inlineData must not carry the "data:image/jpeg;base64," prefix.
    const data = dataUrl.slice(dataUrl.indexOf(",") + 1);
    if (!dataUrl.startsWith("data:image/jpeg;base64,") || data.length === 0) return undefined; // empty or not a JPEG: send no photo
    return { mime: "image/jpeg", data };
  } catch {
    return undefined;
  }
}

async function post<T>(path: string, body: object, timeoutMs: number): Promise<{ data: T; model: string; prompt_version: string; schema_version: string } | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const json = (await res.json()) as AiReply<T>;
    if (json.ok) {
      record(true);
      return { data: json.data, model: json.model, prompt_version: json.prompt_version, schema_version: json.schema_version };
    }
  } catch {
    // network error or timeout: fall through to the silent fallback
  } finally {
    clearTimeout(timer);
  }
  record(false);
  return null;
}

export async function fetchAiQuestions(file: File | null, description: string, known: string[]): Promise<(AiQuestions & { photoSent: boolean }) | null> {
  if (!aiEnabled()) return null;
  const photo = file ? await resizeForAi(file) : undefined;
  const r = await post<AiQuestions>("/api/ai/questions", { description: scrubPii(description), ...(photo ? { photo } : {}), known: known.map(scrubPii) }, QUESTIONS_TIMEOUT_MS);
  // photoSent: the gate only applies when a photo really went to the model (a failed resize sends none).
  return r ? { ...r.data, photoSent: Boolean(photo) } : null;
}

export async function fetchAiAssess(
  file: File | null,
  description: string,
  answers: { question: string; answer: string }[],
): Promise<{ data: AiAssessResult; model: string; prompt_version: string; schema_version: string; photoSent: boolean } | null> {
  if (!aiEnabled()) return null;
  const photo = file ? await resizeForAi(file) : undefined;
  const r = await post<AiAssessResult>("/api/ai/assess", { description: scrubPii(description), ...(photo ? { photo } : {}), answers: answers.map((a) => ({ question: scrubPii(a.question), answer: scrubPii(a.answer) })) }, ASSESS_TIMEOUT_MS);
  return r ? { ...r, photoSent: Boolean(photo) } : null;
}
