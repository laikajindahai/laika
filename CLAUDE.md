# CLAUDE.md

Project guide for the AI-Powered Animal Rescue Coordination App (working demo name: **laika**; final name TBD: laika / laika / laika).
Source of truth: `docs/PRD.pdf` (PRD v3.0, Dec 8, 2026). Build plan: `docs/BUILD_PLAN.md`.

## Product

A coordination layer for animal rescue in India. A citizen who finds an animal in distress sends one WhatsApp message (photo, voice note, location pin) or a missed call, in any language. An AI coordinator triages the case, guides the reporter through the golden hour, dispatches the right rescuer, vehicle and vet, and follows the animal through treatment, release or adoption.

**Core problem:** rescues fail *after* the report. Nobody to call, NGOs drowning in chaotic WhatsApp groups, no vehicle, no foster, no follow-up. Reporting alone does not save the animal. Coordination does.

**Three pillars**
1. **Reporting**: zero-form intake. One photo, voice note, location pin or missed call. No account, no form, any language. At most one tap-answer follow-up. OTP only after the report is accepted.
2. **Assessing**: AI analyzes photo/video/text/voice, ranks urgency (over-triages on purpose), writes a facts-only summary (never a diagnosis), flags needs (first-aid, specialty, equipment). Humans confirm anything below high confidence.
3. **Responding**: claim-with-ETA dispatch down a timed escalation ladder, matched by ETA, vehicle, skills and load. Tracks the animal, not just the report, to outcome.

**Urgency levels:** CRITICAL (immediate dispatch, ladder starts at once) · HIGH (respond within 1 hour) · WATCH (wait-and-watch guidance + re-check reminder, escalate only on trigger) · LOW (queued, auto-handled).

**Actors:** reporter, pet owner, NGO coordinator, rescuer/volunteer, vet/clinic, transport driver, foster, feeder, shelter, municipality, RWA, adopter.

## Design principles

1. **WhatsApp-first, app-second.** A person over a bleeding dog will not install anything. The app is for responders and coordinators.
2. **Animal-centric, not report-centric.** The Animal is the core entity with persistent identity; reports, treatments, ABC events and adoption attach to it.
3. **Coordinate inside the tools people already use.** The AI works inside existing WhatsApp groups first and removes admin work before asking anyone to switch tools.
4. **Measure the animal, not the app.** Time to first human contact, critical-miss rate, survival to release, volunteer retention. Not downloads or NPS.
5. **Never broadcast.** The AI calls the next person on the ladder, WhatsApp first, voice only on silence. No public alert blasts.

Supporting rules from the PRD:
- **Over-triage on purpose.** A false HIGH costs time; a missed CRITICAL costs a life. Measure recall on critical cases, not average accuracy.
- **Facts only, never a diagnosis** in AI summaries.
- **No leaderboards, no live public volunteer map.** Reporters see an ETA and a status, nothing more.
- Ambiguous photo → ask for a 10-second video (gait, breathing, spinal injury).

## Tiered autonomy (PRD section 37)

| Tier | Mode | Examples |
|---|---|---|
| **Tier 1** | Auto | Summaries, routing suggestions, status updates |
| **Tier 2** | Human confirms | Low-confidence triage, duplicate merges, medication flags |
| **Tier 3** | Human only | Euthanasia, legal filings, any disclosure of personal data |

Related safety rules:
- **Allow-listed first-aid scripts**, reviewed by vets. The AI selects a script; it never improvises medical text.
- Audit log for every AI decision, human override, data access and disclosure.
- Consent and minimal retention; reporter anonymity by default; volunteer location shared only with the assigned org during an active case.
- Vision, language and routing modules stay independent.

## Conventions for this repo

- Demo scope is defined in `docs/BUILD_PLAN.md`. Do not build PRD features outside it.
- Anything simulated must be labeled **"Demo"** in the UI (see BUILD_PLAN).
- **Gemini** (Google, free tier) is the only AI in the app: triage, follow-up questions and the dispatch ranking profile. Everything else is scripted or seeded. Decided Dec 10, 2026: Gemini covers every AI need and is free; the Claude API would be paid.
- **Backend: Supabase (Postgres, Auth, Storage).** It is the source of truth for the store, offers, sessions, auth and role gating (`proxy.ts`). Decided on Dec 9, 2026, replacing the earlier "no database" demo rule; the user accepted this scope.
- **localStorage is only for drafts and UI preferences** (for example the report draft and display settings). No case, org, volunteer, offer, notification or session data lives there.
- **Supabase secrets:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_PROJECT_REF` are in `.env.local`; never open or print that file. The service-role key is server-only (route handlers, server actions), never `NEXT_PUBLIC_` and never in client code. The CLI token and DB password come from the terminal env vars `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`; never write them to a file, a commit or a log.
- Row Level Security on every table. Anonymous reporters stay anonymous by default (see the privacy rules above).
- Never put the Gemini API key (`GEMINI_API_KEY`) in client code; call Gemini only from a Next.js route handler through `lib/ai/gemini.ts`.

## Gemini work (see docs/gemini/PLAN.md)

- Commands: `npm run typecheck`, `npm test` (vitest, offline). A Stop hook runs both.
- `lib/ai/gemini.ts` is the only Gemini caller.
- Edit the zod schema, not generated Gemini schemas or prompts, once Phase 1 lands.
