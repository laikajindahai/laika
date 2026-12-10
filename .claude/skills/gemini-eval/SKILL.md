---
name: gemini-eval
description: Run the Gemini triage fixtures (animal gate, follow-up questions, safety flag) offline or against the live model, and read the result. Use after any change to lib/ai, app/api/ai, prompts or dispatch profiles.
---

# Gemini eval

1. Offline, no network, free (this is also what the Stop hook runs):
   `npm run typecheck` then `npm test`. `tests/eval/triage.eval.test.ts` replays the recordings in
   `tests/fixtures/triage/recorded/` against `tests/eval/triage.expectations.json`.
2. Live, costs a few cents, needs the dev server (`npm run dev`) with the server's own Gemini key. Never read `.env.local`:
   `npm run eval:gemini` (add `-- --record` to refresh the recordings, `-- --base http://localhost:3001` for another port).
   A 429 or 5xx from Gemini is retried with a wait; a persistent one is a quota problem, not a test failure.
3. Fixture images are git-ignored (third-party). Rebuild with `node scripts/fetch-fixtures.mjs`.
4. Ranking: `node scripts/rank-probe.mjs CRITICAL orthopaedic` prints the profile Gemini names for one request.

## The rules the fixtures protect

- Only `animal_present: "no"` with a photo rejects. A blurry, dark, partial, dead, or screenshot-of-an-animal photo must come back `yes` or `unsure`, never `no`.
- A rejected photo: no case, no questions, fixed copy from `lib/ai/gate.ts`.
- Questions: 0 to 4, at most 3 required, at most 2 when CRITICAL, each with a reason. Code enforces this in `lib/ai/questions.ts`.
- Safety text is fixed copy chosen by a flag (`lib/ai/safety.ts`). The model never writes it.
- Gemini names a dispatch profile; the numbers are in `lib/dispatchConfig.ts`.

## Fixtures still missing (need real photos)

Bleeding dog, fracture, emaciated dog, cow with a wound, injured bird, snake indoors, selfie. Until they exist the severity
expectations (CRITICAL on bleeding, antivenom for a snake) are covered only by unit tests of the code rules.
