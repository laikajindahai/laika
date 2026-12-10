# Current state of the Gemini integration (recon, 2026-12-10)

Stack: Next.js 16.5.1, TypeScript, zod 4, @google/genai 3.8, Supabase. Model `gemini-3.5-flash-lite` (override `GEMINI_MODEL`).

## Callers
Only `lib/ai/gemini.ts` `callGemini()`: 15 s deadline, temperature 0.2, one retry on 5xx, one fallback to the default model on 404. Structured output is enforced with `responseMimeType` + `responseSchema`, then re-checked with zod. Photo is sent first, text after. Client side: `lib/ai/client.ts` (resize to 1024 px JPEG, 8 s questions / 18 s assess timeouts, silent fallback to static questions and rule-based triage). `lib/ai/guard.ts`: 3 MB body cap, 30 req/min/IP, strict zod inputs, PII scrub.

## Routes and prompts (string literals in each route)
- `/api/ai/questions`: always 3-5 questions (`.min(3)`), no rejection path.
- `/api/ai/assess`: species (incl. "unknown"), urgency 4 levels, care_level, capabilities, confidence, needs_human_review, photo_matches_description, first_aid_card_id (allow-listed).
- `/api/ai/rank`: anonymous candidates in, six integer weights summing to 100 out; `lib/autoDispatch.ts` validates and falls back to `PRESET_WEIGHTS`.

## Gaps
- Schema defined twice (Gemini `Type` and zod) per route; prompts not versioned; no model/prompt version stored.
- Mug bug (from code, not yet reproduced live): no non-animal rejection; `species:"unknown"` and `photo_matches_description:false` are returned but the report page still creates a case and shows questions.
- No tests, no typecheck script, no eval harness (added in Phase 0: `typecheck`, `test`).
- Hospital data (`data/hospitals.json`, 112): has lat/lng, rating, ratingCount, speciesTags, services, open24x7, hours, emergency. No capacity or cost.
