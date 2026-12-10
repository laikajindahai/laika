# BUILD_PLAN: One-Day Demo

Working name: **laika**. Source: `docs/PRD.pdf` v3.0. Scope: a one-day, pitch-ready demo. **No app code is written yet.** This is the plan.

## 1. Goal

Deliver the live demo defined in PRD section 38: *a Kannada voice note becomes a triaged case card with first-aid guidance to the reporter, a claim-with-ETA dispatch, and a vet pre-arrival brief, in under two minutes.* It must also show the pitch beats: voice note in, case card out, ladder dispatch, outcome back.

Evaluation themes to hit: problem understanding, thinking, AI usage, execution.

## 2. Stack and hard constraints

- **Next.js (App Router) + TypeScript**, Tailwind for styling.
- **Gemini for triage** (free tier), called only from server route handlers (`/api/ai/questions`, `/api/ai/assess`, `/api/ai/rank`) through `lib/ai/gemini.ts`. The key (`GEMINI_API_KEY`) lives in `.env.local`, never in client code.
- **Seeded mock data**, held in TypeScript modules. **No database.** Case state during a session lives in client state (React context, optionally `sessionStorage`).
- **No real integrations**: no WhatsApp, telephony, maps, SMS or OTP.
- Deploy target: local `npm run dev`, optionally Vercel for the pitch.

## 3. Real vs simulated

| Feature | Status | Notes |
|---|---|---|
| Report page (photo or text upload) | **Real** | Photo as base64 image or text goes to Gemini |
| Gemini triage (animal check, severity, urgency, summary, first-aid script) | **Real** | The live AI calls in the product |
| Coordinator queue (ranked case cards) | **Real** | Seeded cases plus any new live case, sorted by urgency |
| Claim-with-ETA ladder | **Real UI, animated simulation** | Timed ladder over seeded responders; no real messages |
| WhatsApp chat | **Simulated, "Demo"** | Phone-style mockup, scripted conversation |
| Voice agent call | **Simulated, "Demo"** | Call screen, scripted transcript, waveform, timer |
| Missed-call-back | **Simulated, "Demo"** | Scripted flow screen |
| Vet pre-arrival brief | **Templated** | Rendered from the case card; no extra AI call |

**Labeling rule:** every simulated screen carries a persistent, visible **"Demo"** badge (top corner of the phone or call frame) plus a one-line caption such as "Scripted demo: no real WhatsApp connection". The `<DemoBadge />` component is mandatory on all three simulated screens.

## 4. Demo flow (PRD section 38)

Target runtime: **under 2 minutes**, run from a single "Run demo" path with a presenter-friendly stepper.

| Step | Screen | What the audience sees | Real or scripted |
|---|---|---|---|
| 1 | `/demo/whatsapp` | Reporter sends a Kannada voice note and a photo plus location pin. The AI replies in-chat. | Scripted |
| 2 | `/demo/whatsapp` to `/report` | The same case is shown being created. For the live variant, the presenter uploads a photo or text on the report page. | Real triage |
| 3 | Case card | Urgency CRITICAL, facts-only summary, needs flags, confidence | Real (Gemini) |
| 4 | WhatsApp (continued) | First-aid guidance arrives in the reporter's language from the allow-list | Scripted text, script chosen by Gemini |
| 5 | `/queue` | Case lands at the top of the ranked queue | Real |
| 6 | Ladder panel | Case offered to responder 1, silence, then responder 2 claims with an ETA. WhatsApp first, voice only on silence. | Animated simulation |
| 7 | Vet pre-arrival brief | Clinic sees the case card, ETA and first-aid given before the animal arrives | Templated |
| 8 | WhatsApp (end) | Status update and outcome photo back to the reporter ("Outcome back") | Scripted |

Side screens (shown if time allows, or as backup): `/demo/voice` and `/demo/missed-call`.

## 5. Screens and routes

```
/                      Landing: three big buttons (Upload image, Message, Call) + SOS (PRD 29)
/report                Real: photo upload or text -> Gemini triage -> case card
/queue                 Real: ranked coordinator queue, case detail, accept/reassign
/case/[id]             Case card + ladder + vet brief + tier labels
/demo/whatsapp         Simulated (Demo): phone-style chat
/demo/voice            Simulated (Demo): call screen
/demo/missed-call      Simulated (Demo): missed-call-back flow
/api/ai/assess         Route handler: calls Gemini, returns validated JSON
```

## 6. Feature specs

### 6.1 Report page (real)
- Inputs: image file (compressed client-side to about 1280px, JPEG) and/or free text; optional location text. No account, no form fields beyond these.
- "Use sample" buttons load seeded photos so the demo does not depend on the venue's files.
- Submit sends to `/api/triage`; show a loading state, then the case card.
- If the AI returns low confidence, show the **one tap-answer question** ("Is the animal in immediate danger? Yes / No / Not sure") and re-run, as in PRD 5.2.

### 6.2 Gemini triage (real)
- Model: Gemini Flash-Lite with vision (override with `GEMINI_MODEL`), called server-side. Use structured JSON output, validated with `zod`.
- **Prompt rules (from PRD 6 and 37):**
  - Over-triage on purpose: when unsure between two levels, choose the higher.
  - Summary is **facts only, never a diagnosis**.
  - Do not write medical advice. Pick one `first_aid_script_id` from the allow-list; the app renders vet-approved text for that id.
  - If the photo is ambiguous, set `request_video: true`.
  - Return a `confidence` value; below the threshold (0.75) the case is marked **Tier 2: human confirm**.
- **Response schema**

```ts
type Triage = {
  urgency: "CRITICAL" | "HIGH" | "WATCH" | "LOW";
  confidence: number;            // 0-1
  species: string;
  summary: string;               // facts only, 1-3 sentences
  visible_cues: string[];        // e.g. "bleeding from hind leg", "on road"
  needs: ("first_aid" | "vehicle" | "large_animal" | "vet" | "isolation")[];
  danger_flags: string[];        // traffic, water, aggression
  first_aid_script_id: string;   // must be in allow-list
  request_video: boolean;
  follow_up_question?: string;   // at most one, tap-answerable
  wait_and_watch: boolean;
  tier: 1 | 2;                   // 2 if confidence < 0.75 or flags need review
};
```

- **Allow-list** (`lib/firstAid.ts`, written by us, labeled "vet-reviewed" for the demo): `hit_by_vehicle`, `bleeding_wound`, `heat_stress`, `puppy_kitten_alone`, `bird_injured`, `snake_sighting`, `bite_wash`, `no_script`. Each has English plus Kannada and Hindi text. Reviewed-by labels are placeholders and flagged as such.
- **Safety net:** if the API fails or times out (8s), fall back to a pre-computed result for the seeded case so the demo never stalls. Show no fake "AI" label on fallback results; mark them "cached demo result".

### 6.3 Coordinator queue (real)
- Seeded with about 8 cases across all four urgency levels, mixed species, one duplicate pair, one WATCH case, one lost-pet match (LOW).
- Ranked by urgency, then age. New live cases insert at the correct rank with an entry animation.
- Case card: photo, urgency chip, facts-only summary, needs flags, location, age, source channel, confidence, tier badge, one-tap Accept / Decline / Reassign.
- **Tiered autonomy visible:** Tier 1 (auto), Tier 2 (confirm) and Tier 3 (human only) badges appear on actions. The duplicate pair shows a "Tier 2: merge? one tap" action.

### 6.4 Claim-with-ETA ladder (animated simulation)
- Seeded responders (name, vehicle, skills, on-shift, distance, reliability kept private).
- Sequence: match by ETA/vehicle/skills/load, offer to responder 1 (WhatsApp icon, countdown 8 to 10s accelerated), **silence**, escalate to responder 2, and only then a voice-call icon ("voice only on silence"), claim with ETA ("12 min"), transport and vet picked in the same step.
- Visual: vertical ladder, active rung pulses, timer ring, status text. A "No broadcast" note makes the principle explicit.
- Fires a status update into the WhatsApp mockup if it is open.

### 6.5 WhatsApp mockup (simulated, "Demo")
- Phone-style frame, WhatsApp-like bubbles, typing indicator, timestamps.
- Scripted script, about 10 messages: Kannada voice-note bubble (with transcript shown below it, translated), photo, location pin, AI reply ("Got it. Looks serious. Help is being arranged."), one tap-button question, first-aid guidance, "Rescuer Ravi is on the way, ETA 12 min", outcome photo and "Reached clinic".
- Controlled by Next / Auto-play (message timing about 1.2s).
- Content of the guidance message comes from the allow-listed script chosen in triage when run live; otherwise from the scripted set.

### 6.6 Voice agent (simulated, "Demo")
- Phone call screen: caller name/number, timer counting up, mute/speaker buttons (non-functional), animated waveform (CSS/canvas, two voices alternate).
- Scripted transcript appears line by line (agent and caller, Kannada/Hindi mix with English subtitles).
- At the end: "Case auto-created from call" card using the same case-card component, linking to the queue.

### 6.7 Missed-call-back (simulated, "Demo")
- Flow screen with four stages: missed call received, AI calls back, voice intake (short transcript), case created. Each stage lights up in turn. Uses the same case-card output.

## 7. Seed data (`lib/seed/`)

- `cases.ts`: about 8 cases with photos (in `public/seed/`), locations, timestamps and precomputed triage results.
- `responders.ts`: about 5 responders with ETA, vehicle, skills, on-shift state.
- `clinics.ts`: 2 clinics (open, able, willing; isolation yes/no) for the vet brief.
- `scripts.ts`: the WhatsApp and voice scripts, plus Kannada/Hindi first-aid texts.
- `firstAid.ts`: allow-list.
- Photos: use licensed or self-generated placeholder images; no scraped photos. Keep graphic content mild.

## 8. Project structure (planned)

```
app/
  page.tsx
  report/page.tsx
  queue/page.tsx
  case/[id]/page.tsx
  demo/{whatsapp,voice,missed-call}/page.tsx
  api/triage/route.ts
components/
  CaseCard.tsx  UrgencyChip.tsx  TierBadge.tsx  DemoBadge.tsx
  Ladder.tsx  PhoneFrame.tsx  Waveform.tsx  VetBrief.tsx
lib/
  triage.ts (prompt + zod schema)  firstAid.ts  seed/*  state.tsx
docs/
  PRD.pdf  BUILD_PLAN.md
```

## 9. One-day schedule (about 10 working hours)

| Block | Time | Output |
|---|---|---|
| Setup | 0:00-0:45 | `create-next-app`, Tailwind, env, types, seed data skeleton, `DemoBadge` |
| Triage core | 0:45-2:15 | `/api/triage`, prompt, zod validation, allow-list, fallback |
| Report page | 2:15-3:15 | Upload/text UI, image compression, loading, follow-up question |
| Case card and queue | 3:15-5:00 | `CaseCard`, ranking, seeded cases, tier badges, live insert |
| Ladder | 5:00-6:15 | Animated claim-with-ETA ladder, vet brief |
| WhatsApp mockup | 6:15-7:30 | Phone frame, scripted chat, auto-play |
| Voice and missed-call | 7:30-8:45 | Call screen, waveform, transcript, missed-call flow |
| Stitch the demo | 8:45-9:30 | Stepper to run the section 38 flow end to end, timing under 2 min |
| Polish and rehearse | 9:30-10:00+ | Fallbacks, mobile check, three full rehearsals |

**Cut order if behind schedule:** missed-call-back, then voice agent, then vet brief polish. Never cut: report page, Gemini triage, queue, ladder, WhatsApp mockup.

## 10. Acceptance checklist

- [ ] Full section 38 flow runs in under 2 minutes without touching the network, except one triage call (with fallback).
- [ ] Upload a photo or type text on `/report` and get a real Gemini triage within about 5s.
- [ ] Triage output validates against the schema; first-aid text only ever comes from the allow-list.
- [ ] Over-triage behavior visible: an ambiguous test image yields a higher level and `request_video`.
- [ ] Queue ranks by urgency; a live case inserts at the right position.
- [ ] Ladder animates WhatsApp offer, silence, voice call, claim with ETA; no broadcast.
- [ ] All three simulated screens show the **"Demo"** badge at all times.
- [ ] Tier 1/2/3 labels are visible on relevant actions.
- [ ] No API key in the client bundle; no database; no real external messaging.

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Live API slow or offline at the pitch | 8s timeout, cached fallback for seeded sample photos, rehearse offline |
| AI output malformed or unsafe | zod validation, allow-list for first-aid, retry once then fallback |
| Kannada audio expectations | Voice note is scripted in the mockup; be explicit it is a Demo, not live speech recognition |
| Overpromising | Demo badge, captions, and an "in this demo vs in production" slide in the pitch |
| Scope creep from the PRD | Anything not listed in section 3 is out of scope for the day |

## 12. Out of scope (for the demo)

Real WhatsApp/Twilio/telephony, speech-to-text, auth/OTP, database, duplicate detection logic (shown only as a seeded Tier 2 example), transport pool, foster matching, ABC registry, municipal tickets, fundraising, adoption, social media intake, SEO work.
