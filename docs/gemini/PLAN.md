# Gemini fix plan (from docs/laika-gemini-brief.txt)

Status: awaiting approval. No code written.

## Decisions (confirmed with the user, 2026-12-10)
- Keep four urgency levels (CRITICAL/HIGH/WATCH/LOW). Brief's critical/high/normal maps to CRITICAL/HIGH/(WATCH|LOW).
- Safety text is allow-list only: the model returns a card id, never writes advice.
- Job 2 extends the existing dispatch (lib/autoDispatch.ts); no new hospital allocator.
- Policy defaults: EN/HI/KN; dead animal -> existing dead_animal card, no rescue dispatch; wildlife -> Forest Dept 1926; max radius = last existing radius step.

## Current state (recon)
- Stack: Next.js 16.5.1, TypeScript, zod 4, @google/genai 3.8, Supabase. No test runner, no `typecheck` script, no eval harness.
- Only Gemini caller: `lib/ai/gemini.ts` `callGemini()` (model `gemini-3.5-flash-lite`, 15 s, temp 0.2, 1 retry on 5xx, responseSchema + zod).
- Three routes: `app/api/ai/questions` (3-5 questions, always), `assess` (urgency, species), `rank` (tunes 6 weights, sums to 100).
- Schemas hand-written twice: Gemini `Type` schema in each route and zod in `lib/ai/schemas.ts`. Prompts are string literals in the routes.
- Mug bug cause (from code, not yet reproduced live): nothing rejects a non-animal. `species: "unknown"` and `photo_matches_description: false` are returned but the report flow still creates a case, and `questions` forces `.min(3)` questions.
- Hospital data: `data/hospitals.json` (112 listings) has lat/lng, rating, ratingCount, speciesTags, services, open24x7, hours, emergency. Missing: capacity, cost tier.
- Dispatch already has preset weights per urgency, radius steps, widening, filters, waves.

## Phases (one branch each, /clear between)
0. Recon doc + scaffolding: docs/gemini/00-current-state.md, CLAUDE.md additions, .claude rule + reviewer agent, `typecheck` script, vitest (ASK before adding), fixture harness skeleton with offline mode.
1. Single schema source: zod schema generates the Gemini schema (zod 4 `z.toJSONSchema`) so prompt and validator cannot drift. Prompts move to `prompts/*.md` with version header; log model/prompt/schema version.
2. Rejection gate: add `animal_present` yes/no/unsure + rejection code and citizen message (<=140 chars, fixed copy by code) to assess. no -> no case, no questions; unsure -> case with needs_human_review and HIGH; never reject blurry or screenshot-with-animal. App-side pre-checks (non-image, size). Fixtures: mug, chair, selfie, laptop, cartoon vs blurry dog, screenshot-of-post.
3. Follow-ups: 0-4 questions (<=3 required, <=2 for CRITICAL), `why_it_changes_action`, cached with the case; safety via allow-listed card id; full triage fields.
4. Job 2 on existing dispatch: weights to a config file with an expertise-override profile and the critical+capability blend; reviews damped by ratingCount; deterministic tie-breaks (shuffle test); scarcity handling and plain-language reason stored and shown in `components/admin/AllocationPlan.tsx`; transport-time confirmation for far critical assignments.
5. Verification: offline fixtures, Stop hook (typecheck + offline eval), live mug and blurry-dog run through the UI, screenshots.

## Out of scope / flagged
- CLAUDE.md says "Claude API for triage only", but the code already uses Gemini. Needs a one-line CLAUDE.md update; not changed without your say-so.
- Brief's hospital capacity/cost fields do not exist in the data; scored as neutral defaults.
- No SDK, model or framework upgrades.

## New dependencies to approve
- A test runner (vitest). Nothing else.
