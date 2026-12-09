# PawAlert pitch flow (four dashboards)

Real test data only: the 112 imported hospital listings (public sources, unverified), one demo organization,
no seeded volunteers, no seeded cases. No paid APIs. Reset any time from Admin, Demo tools, **Load demo data**.

## Who owns what

| Area | URL | Login | Owns |
|---|---|---|---|
| Citizen | `/`, `/report`, `/track/[id]`, `/help`, `/notifications` | none | Report (optional name and phone, shared with the rescuer only after they accept), first aid, own history, live tracking, messages to the rescuer, read-only help directory. Never sees verification. |
| Volunteer | `/volunteer` | phone + 4-digit PIN | Registers itself and asks to join an organization. Until approved: "Waiting for approval", no tasks. Then: task card, Accept / Decline, On the way / Arrived / Rescued / Handed to vet, call the citizen only after accepting, messages, on-shift toggle. |
| Organization | `/ngo` (`/org/*` redirects) | email + password | One dashboard for Hospitals, Veterinarians and NGOs: offers with countdown (Accept / Reject with reason / Pass), own cases, join requests (Approve / Decline), assign own approved volunteers, capacity (kennels, or foster capacity for NGOs), profile, stats. |
| Platform admin | `/admin` | access key | All cases, Needs review, Mark genuine / Flag as fake with "Why this label", duplicate merge and undo, matching settings, Unaccepted list, allocation plan, Organizations (type badge, type filter, Verify), Contacts (imported listings), analytics, demo reset, Clear all cases. |

Each role has its own httpOnly cookie. The proxy confines every cookie to its own area. No public page links to `/admin`.

## Demo logins

- Organization (shown on `/ngo/login`): `supertails@demo.pawalert` / `Supertails@2026`. Labelled "Demo access - not an active partner". Only a salted SHA-256 hash is stored.
- Admin: the key in `ADMIN_ACCESS_KEY` (server only). If unset, the login page shows the fallback demo key.
- Volunteers register themselves at `/volunteer/register`.

## Lifecycle

submitted → verified or under_review → offered → accepted → volunteer_assigned → on_the_way → arrived → rescued → closed
(branches: unaccepted, flagged_fake, merged). Each step writes a timeline event with the actor and notifies the right audience.
Citizens see only: Report received, Checked, Help found, Volunteer assigned, On the way, Rescued.

## Offer flow

Verified organizations of any type are matched the same way: nearest first inside 5 km, then 10, then 20 (admin can
change), and only if they handle the species, are open, and have room. CRITICAL goes to the top 3 at once (2 minutes,
first accept wins). Other cases go one at a time (5 minutes). Reject or timeout moves on. When the last radius is
exhausted the case lands in the admin **Unaccepted** list. Directory listings never receive offers.

## Test script

1. Admin: **Load demo data**. Volunteers: register two, choosing Supertails.
2. Organization (`/ngo/login`): approve both. Citizen: report near Hulimavu (12.8830, 77.5960) with a name and phone.
3. Supertails sees the offer within 2 seconds. Accept, assign volunteer 1.
4. Volunteer 1: Accept (the Call button appears only now), On the way, Arrived, Rescued.
5. Citizen: the tracker and bell show the volunteer's name, vehicle, phone and ETA.

## Not in this demo

No real WhatsApp, SMS, calls or payments. Logins are demo-grade (hashed credentials checked in the browser, a cookie
issued by the server). Triage is scripted. Data lives in the browser's localStorage.
