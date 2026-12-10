import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { jsonSchemaFor, parseReply, schemaVersion } from "./jsonSchema";
import { modelForAttempt, retryable } from "./retry";
import { SYSTEM_INSTRUCTION } from "./prompts/intake";

// The only file that talks to Gemini. Server-only: the key is read from process.env here and never
// reaches the browser (no NEXT_PUBLIC_ variable, and "server-only" fails the build if a client file
// imports this). The key is never logged.

// Flash-Lite: the fast, cheap Flash tier, which fits the 8 s the report form waits. (gemini-3.8-flash and
// gemini-3.6-flash were overloaded or timing out when this was tested.) Override with GEMINI_MODEL.
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
// When the main model is overloaded (503) or rate-limited (429), the next attempt goes to this model, which
// has its own capacity. Override with GEMINI_FALLBACK_MODEL ("none" turns it off).
const DEFAULT_FALLBACK_MODEL = "gemini-3.6-flash";
const TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 4;
// One attempt that hangs must not use the whole deadline: it is cut off and retried. Normal calls take 2 to 6 s.
const ATTEMPT_MS = 8_000;
const BACKOFF_MS = [0, 300, 800, 1500];

// Bytes of a base64 string, so the log can show the image size without printing the image.
function base64Bytes(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

export function aiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

export function fallbackModel(): string | null {
  const m = process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
  return m === "none" || m === aiModel() ? null : m;
}

export function aiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

interface CallOptions<T> {
  userText: string;
  system?: string; // replaces the intake system instruction (the ranking step has no photo)
  label?: string; // for the log line only
  photo?: { mime: string; data: string };
  promptVersion: string;
  out: z.ZodType<T>; // the one schema: it is sent to Gemini (as JSON Schema) and used to check the reply
}

type CallResult<T> = { ok: true; data: T; model: string; prompt_version: string; schema_version: string } | { ok: false; reason: string; detail?: string };

function statusOf(e: unknown): number | undefined {
  const s = (e as { status?: unknown })?.status;
  return typeof s === "number" ? s : undefined;
}

// One structured call: 15 s overall, at most 8 s per attempt, up to 4 attempts on overload, rate limit or server errors (alternating
// with the fallback model), temperature 0.2, the reply checked against the zod schema, which is also what is
// sent to Gemini. A failure here means the photo goes unchecked, so it is worth trying hard within the deadline.
export async function callGemini<T>(opts: CallOptions<T>, primaryModel?: string): Promise<CallResult<T>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { ok: false, reason: "not_configured" };
  const primary = primaryModel ?? aiModel();
  const fallback = fallbackModel();
  const dropped = new Set<string>();
  let model = primary;
  let last = "upstream_error";
  const ai = new GoogleGenAI({ apiKey });
  const deadline = AbortSignal.timeout(TIMEOUT_MS);

  // The image goes first and the text after it, as the Gemini docs recommend for one image plus a prompt.
  const parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] = [];
  if (opts.photo) parts.push({ inlineData: { mimeType: opts.photo.mime, data: opts.photo.data } });
  parts.push({ text: opts.userText });
  const imageBytes = opts.photo ? base64Bytes(opts.photo.data) : 0;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const next = modelForAttempt(attempt, primary, fallback, dropped);
    if (!next) break;
    model = next;
    if (BACKOFF_MS[attempt]) await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt]));
    if (deadline.aborted) return { ok: false, reason: "timeout" };
    const attemptSignal = AbortSignal.any([deadline, AbortSignal.timeout(ATTEMPT_MS)]);
    const t0 = Date.now();
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction: opts.system ?? SYSTEM_INSTRUCTION,
          temperature: 0.2,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchemaFor(opts.out),
          abortSignal: attemptSignal,
        },
      });
      const text = res.text;
      const cand = res.candidates?.[0];
      const base = `[gemini${opts.label ? `:${opts.label}` : ""}] model=${model} image_bytes=${imageBytes} mime=${opts.photo?.mime ?? "none"} http=200 ms=${Date.now() - t0} tokens_in=${res.usageMetadata?.promptTokenCount ?? "?"} tokens_out=${res.usageMetadata?.candidatesTokenCount ?? "?"} finish=${cand?.finishReason ?? "none"} block=${res.promptFeedback?.blockReason ?? "none"}`;
      // Never the image data or the reply text: only the model, sizes, status codes and failing field names.
      const parsed = parseReply(text, opts.out);
      console.info(`${base} prompt=${opts.promptVersion} zod=${parsed.ok ? "ok" : `${parsed.detail}`}`);
      if (!parsed.ok) return { ok: false, reason: parsed.reason, detail: parsed.detail }; // field names only, never values
      return { ok: true, data: parsed.data, model, prompt_version: opts.promptVersion, schema_version: schemaVersion(opts.out) };
    } catch (e) {
      if (deadline.aborted) return { ok: false, reason: "timeout" };
      if (attemptSignal.aborted) {
        console.error(`[gemini] model=${model} attempt=${attempt} cut off after ${ATTEMPT_MS} ms, retrying`);
        last = "timeout";
        continue; // this attempt hung: try again (on the other model) while the deadline allows
      }
      const status = statusOf(e);
      // Status and the API's own message only (it never contains the key or the citizen's text).
      console.error(`[gemini] model=${model} image_bytes=${imageBytes} mime=${opts.photo?.mime ?? "none"} http=${status ?? "error"}`, String((e as Error)?.message ?? "").slice(0, 160));
      last = status ? `upstream_${status}` : "upstream_error";
      if (status === 404) {
        dropped.add(model); // retired or unknown model: try the other one
        if (model === primary && primary !== DEFAULT_MODEL && !dropped.has(DEFAULT_MODEL) && fallback !== DEFAULT_MODEL) {
          return callGemini(opts, DEFAULT_MODEL); // a configured main model that is retired falls back to the built-in default
        }
        continue;
      }
      if (retryable(status)) continue;
      return { ok: false, reason: last };
    }
  }
  return { ok: false, reason: last };
}

