import { z } from "zod";

// The request schema is generated from the same zod schema that checks the reply, so the two cannot
// drift apart. Gemini ignores minLength/maxLength; zod enforces them on the reply.
export function jsonSchemaFor(out: z.ZodType): Record<string, unknown> {
  const { $schema, ...rest } = z.toJSONSchema(out) as Record<string, unknown>;
  void $schema;
  return rest;
}

// A version derived from the generated schema itself (FNV-1a), so it changes whenever the shape does
// and cannot be forgotten. Stored with every result.
export function schemaVersion(out: z.ZodType): string {
  const text = JSON.stringify(jsonSchemaFor(out));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `s-${h.toString(16).padStart(8, "0")}`;
}

export type Parsed<T> = { ok: true; data: T } | { ok: false; reason: "empty_reply" | "invalid_reply"; detail: string };

// Turns the model's reply text into a checked value. Any problem is a model failure, never a partial result.
export function parseReply<T>(text: string | undefined, out: z.ZodType<T>): Parsed<T> {
  if (!text) return { ok: false, reason: "empty_reply", detail: "empty reply" };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid_reply", detail: "reply is not JSON" };
  }
  const r = out.safeParse(json);
  return r.success ? { ok: true, data: r.data } : { ok: false, reason: "invalid_reply", detail: `FAILED at ${r.error.issues.map((i) => (i.path.join(".") || "(object)") + (i.code === "custom" ? `: ${i.message}` : "")).join(",")}` };
}
