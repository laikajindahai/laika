-- Server-side atomic operations. Only the service role may call them.

-- Applies one engine step to one case in a single transaction. p_expected is the version the engine
-- read; if someone else changed the case since, nothing is written and 40001 is raised.
create function public.commit_case(p_case text, p_expected integer, p_patch jsonb, p_offers jsonb, p_events jsonb, p_notifs jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  sets text;
  n integer;
begin
  if p_patch is not null and p_patch <> '{}'::jsonb then
    select string_agg(format('%I = r.%I', k, k), ', ') into sets from jsonb_object_keys(p_patch) as k;
    execute format(
      'update public.cases c set %s, version = c.version + 1, updated_at = now() from jsonb_populate_record(null::public.cases, $1) r where c.id = $2 and c.version = $3',
      sets) using p_patch, p_case, p_expected;
  else
    update public.cases set version = version + 1, updated_at = now() where id = p_case and version = p_expected;
  end if;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'conflict' using errcode = '40001';
  end if;

  if p_offers is not null and jsonb_array_length(p_offers) > 0 then
    insert into public.offers as o (id, case_id, org_id, rank, status, sent_at, expires_at, decline_reason, radius_km, distance_km, decided_at, manual, passed_from, score, why, seen_at, wave)
    select x.id, p_case, x.org_id, x.rank, x.status, x.sent_at, x.expires_at, x.decline_reason, coalesce(x.radius_km, 0), x.distance_km, x.decided_at, coalesce(x.manual, false), x.passed_from, x.score, x.why, x.seen_at, x.wave
    from jsonb_to_recordset(p_offers) as x(id text, org_id text, rank integer, status text, sent_at timestamptz, expires_at timestamptz, decline_reason text, radius_km numeric, distance_km numeric, decided_at timestamptz, manual boolean, passed_from text, score numeric, why text, seen_at timestamptz, wave integer)
    on conflict (id) do update set
      rank = excluded.rank, status = excluded.status, expires_at = excluded.expires_at, decline_reason = excluded.decline_reason,
      radius_km = excluded.radius_km, distance_km = excluded.distance_km, decided_at = excluded.decided_at, manual = excluded.manual,
      passed_from = excluded.passed_from, score = excluded.score, why = excluded.why, seen_at = excluded.seen_at, wave = excluded.wave;
  end if;

  if p_events is not null and jsonb_array_length(p_events) > 0 then
    insert into public.timeline_events (case_id, at, event, actor, internal)
    select p_case, coalesce(x.at, now()), x.event, x.actor, coalesce(x.internal, false)
    from jsonb_to_recordset(p_events) as x(at timestamptz, event text, actor text, internal boolean);
  end if;

  if p_notifs is not null and jsonb_array_length(p_notifs) > 0 then
    insert into public.notifications (audience, recipient_id, case_id, type, title, body, call_phone)
    select x.audience, x.recipient_id, p_case, x.type, x.title, coalesce(x.body, ''), x.call_phone
    from jsonb_to_recordset(p_notifs) as x(audience text, recipient_id text, type text, title text, body text, call_phone text, once boolean)
    where not (coalesce(x.once, false) and exists (
      select 1 from public.notifications n
      where n.case_id = p_case and n.audience = x.audience and n.type = x.type and n.recipient_id is not distinct from x.recipient_id));
  end if;
  return p_expected + 1;
end $$;

-- An organization accepts its offer. One UPDATE ... WHERE status = 'offered' decides the winner: the
-- second caller blocks on the row lock, re-checks the WHERE, finds the case already taken, and loses.
create function public.accept_offer(p_case text, p_org text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  org_name text;
  won text;
  lost record;
  withdrawn text[] := '{}';
begin
  select name into org_name from public.organizations where id = p_org and verified;
  if org_name is null then return jsonb_build_object('ok', false, 'error', 'Organization not found.'); end if;

  update public.cases c set status = 'accepted', accepted_by_org_id = p_org, version = c.version + 1, updated_at = now()
  where c.id = p_case and c.status = 'offered'
    and exists (select 1 from public.offers o where o.case_id = p_case and o.org_id = p_org and o.status = 'pending' and o.expires_at > now())
  returning c.id into won;
  if won is null then return jsonb_build_object('ok', false, 'error', 'That offer is no longer open.'); end if;

  update public.offers set status = 'accepted', decided_at = now() where case_id = p_case and org_id = p_org and status = 'pending';
  for lost in
    update public.offers set status = 'cancelled', decline_reason = 'Accepted by another organization', decided_at = now()
    where case_id = p_case and status = 'pending' returning org_id
  loop
    withdrawn := withdrawn || lost.org_id;
    insert into public.notifications (audience, recipient_id, case_id, type, title, body)
    values ('ngo', lost.org_id, p_case, 'offer_cancelled', 'Offer withdrawn', 'Another organization accepted this case first.');
  end loop;
  insert into public.timeline_events (case_id, event, actor, internal) values (p_case, 'Help found: accepted by ' || org_name, org_name, false);
  insert into public.notifications (audience, case_id, type, title, body)
  values ('citizen', p_case, 'help_found', 'Help found: ' || org_name, 'A rescue organization accepted your report and is arranging a volunteer.');
  return jsonb_build_object('ok', true, 'org_name', org_name, 'withdrawn', to_jsonb(withdrawn));
end $$;

-- Pending offers whose persisted expires_at has passed become "timeout". Safe to run any number of times.
create function public.cron_expire_offers() returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with exp as (
    update public.offers set status = 'timeout', decided_at = now()
    where status = 'pending' and expires_at <= now()
    returning case_id, org_id
  ), ev as (
    insert into public.timeline_events (case_id, event, actor, internal)
    select e.case_id, 'Offer timed out: ' || coalesce(o.name, 'an organization'), 'AI', true
    from exp e left join public.organizations o on o.id = e.org_id returning 1
  ), nt as (
    insert into public.notifications (audience, recipient_id, case_id, type, title, body)
    select 'ngo', e.org_id, e.case_id, 'offer_expired', 'Offer expired',
      'You did not answer in time for the ' || c.label || ' at ' || c.landmark || '. It moved on to another organization.'
    from exp e join public.cases c on c.id = e.case_id returning 1
  ), bump as (
    update public.cases set version = version + 1, updated_at = now() where id in (select case_id from exp) returning 1
  )
  select count(*) into n from exp;
  return n;
end $$;

-- Calls the app's /api/cron/dispatch when its URL and secret are stored in Vault (names cron_url and
-- cron_secret). Without them it does nothing, and the SQL expiry above still runs.
create function public.cron_dispatch_ping() returns void language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  begin
    select decrypted_secret into u from vault.decrypted_secrets where name = 'cron_url';
    select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret';
  exception when others then
    return;
  end;
  if u is null or s is null then return; end if;
  perform net.http_post(url := u, headers := jsonb_build_object('Authorization', 'Bearer ' || s, 'Content-Type', 'application/json'), body := '{}'::jsonb);
end $$;

-- Realtime: a payload-free "something changed" broadcast. Clients re-read their own role-scoped
-- state through the API, so the channel never carries data.
create function public.notify_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('t', tg_table_name), 'change', 'laika-changes', false);
  return null;
end $$;

create trigger cases_ping after insert or update or delete on public.cases for each statement execute function public.notify_change();
create trigger offers_ping after insert or update or delete on public.offers for each statement execute function public.notify_change();
create trigger notifications_ping after insert or update or delete on public.notifications for each statement execute function public.notify_change();
create trigger messages_ping after insert or update or delete on public.messages for each statement execute function public.notify_change();
create trigger timeline_ping after insert or update or delete on public.timeline_events for each statement execute function public.notify_change();

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.my_org_id(), public.my_volunteer_id() to authenticated;
grant execute on function public.commit_case, public.accept_offer, public.cron_expire_offers, public.cron_dispatch_ping to service_role;
