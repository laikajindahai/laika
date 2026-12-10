# laika

*No paw left behind.*

An animal rescue coordination demo for India. A citizen who finds an animal in distress sends one report (photo, note, location). An AI assistant triages the case, and dispatch to nearby hospitals, veterinarians and NGOs is automatic. The citizen sees a plain status and a first-aid card; organizations, volunteers and a platform admin see the rest.

Source of truth for the product is `docs/PRD.pdf`; the demo scope is in `docs/BUILD_PLAN.md`. Anything simulated is labelled **Demo** in the app.

## Roles

| Role | Where | Login |
|---|---|---|
| Citizen | `/` , `/report`, `/track/[id]`, `/help` | None |
| Organization (hospital, veterinarian, NGO) | `/org` (old `/ngo` links redirect) | Email and password |
| Volunteer | `/volunteer` | Phone and 4-digit PIN, approved by the organization |
| Platform admin | `/admin` | Admin access key |

### Demo logins

- Organization: `supertails@demo.pawalert` / `Supertails@2026` (labelled "Demo access - not an active partner").
- Admin: the value of `ADMIN_ACCESS_KEY`. If it is not set, the demo falls back to `admin2026`. Set your own before you deploy.
- Volunteers register themselves at `/volunteer/register` and wait for approval.
- Optional: Admin > Settings > Demo tools > "Add test organizations" adds three organizations labelled "(Test)" with on-shift volunteers (password `Test@2026`).

## How dispatch works

1. The citizen submits. Gemini assesses the photo and text (advisory; the app never lets it lower the urgency).
2. Hard filters pick eligible organizations: verified, on duty, handles the species, suits the care level, open, has capacity, inside the radius (5, then 10, then 20 km).
3. Six factors are scored 0-100 in code: distance, capability fit, availability, volunteers on shift, reviews (Bayesian), past response.
4. Gemini names one ranking profile (critical, high, watch, low, expertise, critical_expertise) from anonymous candidates (A, B, C with numbers only; never names, phones, addresses or coordinates). The weights live in `lib/dispatchConfig.ts`; an invalid or disallowed profile, or any failure, falls back to the default profile for the case.
5. Offers are released in waves by urgency (editable in Admin > Settings). The first accept wins. If nobody accepts, the radius widens; at the end the case goes to the admin as Unaccepted with the reason.
6. Offer timers are saved as timestamps and advanced by the 2-second poll in any open tab, so no admin page has to be open.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the values (names only are listed in .env.example)
npm run dev                  # http://localhost:3000
npm run lint
npm run build && npm start
```

Environment variables (names only; never commit values):

- `GEMINI_API_KEY` - server only. Without it the app uses static questions and rule-based triage.
- `GEMINI_MODEL` - optional. Defaults to `gemini-3.5-flash-lite`. If the configured model is retired the server retries once with the default.
- `ADMIN_ACCESS_KEY` - the admin login key.

Optional: `ORG_SESSION_SECRET`, `VOLUNTEER_SESSION_SECRET` for the demo session cookies.

Useful scripts: `node scripts/ai-smoke.mjs` (sends the photos in `data/test/` to the running app and prints the species), `node scripts/contrast.mjs` (checks every color-token pair).

## Deploy to Vercel

1. Import the repository in Vercel (framework: Next.js).
2. Add the environment variables `GEMINI_API_KEY`, `GEMINI_MODEL` and `ADMIN_ACCESS_KEY` for Production.
3. Deploy. Nothing else is required: there is no database.

## Known limits

- **All data is in the browser's localStorage.** There is no server database. Each browser has its own cases, organizations and volunteers, so cross-device coordination needs a real backend. Clearing site data wipes it. Offers advance only while at least one tab of the app is open somewhere; a case waits (with its timestamps) until a tab opens.
- **Demo authentication.** Organization and volunteer accounts are checked in the browser; the server only issues the role cookie. This is not real authentication.
- **Directory listings are unverified.** The 112 hospital and clinic listings come from public sources and are shown as "Unverified listing". They are phone-directory entries, not partners.
- **Gemini free-tier limits.** Questions, assessment and ranking are three calls per report, and a per-IP limit of 30 calls a minute applies. When a call fails or is rate limited the app falls back silently (static questions, rule-based triage, default profile) and says "AI unavailable" on the case.
- No real WhatsApp, phone calls or push notifications: those are simulated and labelled Demo.
