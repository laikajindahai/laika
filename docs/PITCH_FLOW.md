# PawAlert pitch flow (four dashboards)

Everything is a demo: seeded data in the browser, fictional `+91 90000 xxxxx` numbers, no paid APIs.
Reset any time from Admin, Demo tools, **Load demo data**.

## Who owns what

| Area | URL | Login | Owns |
|---|---|---|---|
| Citizen | `/`, `/report`, `/track/[id]`, `/help`, `/notifications` | none | Report, first aid, own history, live tracking, messages to the rescuer, read-only help contacts. Never sees verification. |
| Volunteer | `/volunteer` | phone + 4-digit PIN | Task card, Accept / Decline, On the way / Arrived / Rescued / Handed to vet, call the citizen only after accepting, messages, on-shift toggle. |
| NGO | `/ngo` (`/org/*` redirects) | email + password | Offers with countdown (Accept / Reject with reason / Pass to partner), own cases, assign own volunteers, capacity, profile, stats. Verification badge only. |
| Platform admin | `/admin` | access key | All cases, Needs review, Mark genuine / Flag as fake with "Why this label", duplicate merge and undo, matching settings, Unaccepted list, allocation plan, NGO verification, contacts, analytics, surge, demo reset. |

Each role has its own httpOnly cookie. The proxy confines every cookie to its own area. No public page links to `/admin`.

## Demo logins (also shown on each login page)

- NGO: `koramangala@pawrescue.example` / `ngo2026`
- Volunteer: `+91 90000 20001` / `1234`
- Admin: the key in `ADMIN_ACCESS_KEY` (server only). If unset, the login page shows the fallback demo key.

## Lifecycle

submitted → verified or under_review → offered → accepted → volunteer_assigned → on_the_way → arrived → rescued → closed
(branches: unaccepted, flagged_fake, merged). Each step writes a timeline event with the actor and notifies the right audience.
Citizens see only: Report received, Checked, Help found, Volunteer assigned, On the way, Rescued.

## Offer flow

Nearest verified NGOs within 5 km, then 10, then 20 (admin can change). CRITICAL goes to the top 3 at once
(2 minutes, first accept wins). Other cases go one NGO at a time (5 minutes). Reject or timeout moves on.
When the last radius is exhausted the case lands in the admin **Unaccepted** list, where an admin can widen the radius or route by hand.

## 5-minute demo script

1. **Citizen** (`/report`): photo, description, location pin, two tap answers. Land on `/track/...`. Show the first-aid card and simple status.
2. **Admin** (`/admin`): the report is under review or verified. Open it, show "Why this label", Mark genuine.
3. **NGO** (`/ngo`): Koramangala sees the offer with a countdown. Accept. Show another NGO rejecting with a reason and one passing to a partner.
4. **NGO**: assign one of its own volunteers (Suggest best).
5. **Volunteer** (`/volunteer`): Accept, the Call button appears only now. On the way, the map starts. Arrived, Rescued.
6. **Citizen**: the tracker, the bell and the message thread update without a refresh.
7. **Admin**: duplicate review (merge, undo merge), Unaccepted (widen radius), allocation plan, Simulate surge.

## Not in this demo

No real WhatsApp, SMS, calls or payments. Logins are demo-grade (hashed credentials checked in the browser, a cookie issued by the server).
Triage is scripted. Data lives in the browser's localStorage.
