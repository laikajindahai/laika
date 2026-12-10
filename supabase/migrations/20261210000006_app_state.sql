-- The app's shared state, held on the server. Each key is one document (the case store, notifications,
-- messages, settings, listing visibility). Only server routes read or write it, with the service role:
-- RLS is on and there are no policies, and anon and authenticated have no grants at all.
--
-- Writes are serialized by a short lease lock (app_lock): a server route takes the lease, loads the
-- documents, applies the same mutation code the app always used, saves the changed documents and releases
-- the lease in one call. A lease that is not released (a crashed request) expires on its own.

create table public.app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.app_lock (
  id int primary key check (id = 1),
  holder text,
  until timestamptz not null default now()
);
insert into public.app_lock (id, holder, until) values (1, null, now());

-- Bumped on every commit, so a client poll can skip a reload when nothing changed.
create sequence public.app_state_rev;

alter table public.app_state enable row level security;
alter table public.app_lock enable row level security;
revoke all on public.app_state, public.app_lock from anon, authenticated, public;
revoke all on sequence public.app_state_rev from anon, authenticated, public;

-- Take the lease (or return ok=false if someone else holds a live one) and return every document.
create function public.state_begin(p_holder text, p_ms int)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  got int;
begin
  update app_lock set holder = p_holder, until = now() + make_interval(secs => p_ms / 1000.0)
  where id = 1 and (holder is null or until < now());
  get diagnostics got = row_count;
  if got = 0 then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object(
    'ok', true,
    'rev', (select last_value from app_state_rev),
    'data', coalesce((select jsonb_object_agg(key, value) from app_state), '{}'::jsonb)
  );
end $$;

-- Save the changed documents and release the lease, only if the caller still holds it.
create function public.state_commit(p_holder text, p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  k text;
  v jsonb;
  r bigint;
begin
  perform 1 from app_lock where id = 1 and holder = p_holder and until > now() for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  for k, v in select * from jsonb_each(coalesce(p_changes, '{}'::jsonb)) loop
    insert into app_state (key, value, updated_at) values (k, v, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end loop;
  if p_changes is not null and p_changes <> '{}'::jsonb then
    r := nextval('app_state_rev');
  else
    r := (select last_value from app_state_rev);
  end if;
  update app_lock set holder = null, until = now() where id = 1;
  return jsonb_build_object('ok', true, 'rev', r);
end $$;

-- Release without saving (an error inside the request).
create function public.state_release(p_holder text)
returns void language sql security invoker set search_path = public as $$
  update app_lock set holder = null, until = now() where id = 1 and holder = p_holder
$$;

-- Read every document without the lease (for polls). Returns the revision too.
create function public.state_read()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'rev', (select last_value from app_state_rev),
    'data', coalesce((select jsonb_object_agg(key, value) from app_state), '{}'::jsonb)
  )
$$;

create function public.state_rev()
returns bigint language sql stable security invoker set search_path = public as $$
  select last_value from app_state_rev
$$;

revoke all on function public.state_begin(text, int), public.state_commit(text, jsonb), public.state_release(text),
  public.state_read(), public.state_rev() from anon, authenticated, public;
grant execute on function public.state_begin(text, int), public.state_commit(text, jsonb), public.state_release(text),
  public.state_read(), public.state_rev() to service_role;
grant all on public.app_state, public.app_lock to service_role;
grant usage, select on sequence public.app_state_rev to service_role;
