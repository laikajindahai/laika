-- Row Level Security on every table. Writes happen only through the service role (server routes), so
-- there are no insert/update/delete policies for anon or authenticated.
alter table public.organizations enable row level security;
alter table public.volunteers enable row level security;
alter table public.cases enable row level security;
alter table public.reports enable row level security;
alter table public.offers enable row level security;
alter table public.timeline_events enable row level security;
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
alter table public.hospital_listings enable row level security;
alter table public.settings enable row level security;
alter table public.ai_calls enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

-- Who is calling? Both functions bypass RLS on purpose (they only look up the caller's own id).
create function public.my_org_id() returns text language sql stable security definer set search_path = public as $$
  select id from public.organizations where auth_user_id = auth.uid()
$$;
create function public.my_volunteer_id() returns text language sql stable security definer set search_path = public as $$
  select id from public.volunteers where auth_user_id = auth.uid() and status = 'approved'
$$;
grant execute on function public.my_org_id(), public.my_volunteer_id() to authenticated;

-- ---- organizations: an org reads its own row only. The public directory is the view below.
grant select on public.organizations to authenticated;
create policy org_self on public.organizations for select to authenticated using (auth_user_id = auth.uid());

create view public.public_orgs with (security_invoker = false) as
  select id, name, type, lat, lng, species, services, capacity, kennels_used, open_24x7, emergency, is_demo, is_test, on_duty, verified, listing_id, rating_count, rating_mean
  from public.organizations where verified;
grant select on public.public_orgs to anon, authenticated;

-- ---- volunteers: an org reads its own volunteers; a volunteer reads their own row (no PIN or secrets live here).
grant select on public.volunteers to authenticated;
create policy vol_org on public.volunteers for select to authenticated using (org_id = public.my_org_id());
create policy vol_self on public.volunteers for select to authenticated using (auth_user_id = auth.uid());

-- ---- cases: an org reads cases it has an offer for or accepted; a volunteer reads their own task.
-- Column grants keep private columns away from them: the citizen's phone and name, the tracking
-- token, the ranking of other organizations, and the silent verification score.
grant select (
  id, animal_id, reported_at, species, label, description, photo_path, thumb_path, lat, lng, landmark, status,
  urgency, confidence, parameters, summary, first_aid_script_id, service_type, ai, needs_human_confirm,
  ai_unavailable, offer_radius_km, accepted_by_org_id, rescuer_id, volunteer_response, start_lat, start_lng,
  accepted_at, eta_seconds, eta_minutes, outcome, channel, version, updated_at
) on public.cases to authenticated;
create policy case_org on public.cases for select to authenticated using (
  accepted_by_org_id = public.my_org_id()
  or exists (select 1 from public.offers o where o.case_id = cases.id and o.org_id = public.my_org_id())
);
create policy case_volunteer on public.cases for select to authenticated using (rescuer_id = public.my_volunteer_id());

-- The citizen's contact, only after the organization or the volunteer accepted.
create view public.case_contacts with (security_invoker = false) as
  select c.id as case_id, c.citizen_name, c.citizen_phone
  from public.cases c
  where c.accepted_by_org_id = public.my_org_id()
     or (c.rescuer_id = public.my_volunteer_id() and c.volunteer_response = 'accepted');
grant select on public.case_contacts to authenticated;

-- ---- reports: same visibility as the case, without the contact or the photo fingerprint.
grant select (id, case_id, animal_id, channel, description, photo_name, photo_path, thumb_path, lat, lng, landmark, ai_photo_matches, answers, created_at)
  on public.reports to authenticated;
create policy report_visible on public.reports for select to authenticated using (
  exists (select 1 from public.cases c where c.id = reports.case_id)
);

-- ---- offers: an org reads only its own.
grant select on public.offers to authenticated;
create policy offer_own on public.offers for select to authenticated using (org_id = public.my_org_id());

-- ---- timeline: public steps of a visible case only (internal notes stay with the admin).
grant select on public.timeline_events to authenticated;
create policy timeline_visible on public.timeline_events for select to authenticated using (
  not internal and exists (select 1 from public.cases c where c.id = timeline_events.case_id)
);

-- ---- notifications: only those addressed to the caller.
grant select on public.notifications to authenticated;
create policy notif_org on public.notifications for select to authenticated using (audience = 'ngo' and recipient_id = public.my_org_id());
create policy notif_volunteer on public.notifications for select to authenticated using (audience = 'volunteer' and recipient_id = public.my_volunteer_id());

-- ---- messages: of a visible case.
grant select on public.messages to authenticated;
create policy messages_visible on public.messages for select to authenticated using (
  exists (select 1 from public.cases c where c.id = messages.case_id)
);

-- ---- hospital listings: a public phone directory. Hidden listings stay hidden.
grant select on public.hospital_listings to anon, authenticated;
create policy listings_public on public.hospital_listings for select to anon, authenticated using (not hidden);

-- settings and ai_calls: no policy at all. Only the service role reads them.
