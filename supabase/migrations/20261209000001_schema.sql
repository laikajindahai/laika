-- Laika schema. All writes go through server routes (service role). Clients only read, through RLS.
create extension if not exists pgcrypto;

create or replace function public.rid(prefix text) returns text language sql volatile as $$
  select prefix || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)
$$;

-- ---------------------------------------------------------------- organizations
create table public.organizations (
  id text primary key default public.rid('org-'),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  type text not null check (type in ('hospital', 'veterinarian', 'ngo')),
  registration_number text not null default '',
  contact_person text not null default '',
  phone text not null default '',
  email text not null,
  address text not null default '',
  service_area text not null default '',
  lat double precision not null,
  lng double precision not null,
  species text[] not null default '{}',
  services text[] not null default '{}',
  capacity integer not null default 0,
  kennels_used integer not null default 0,
  open_24x7 boolean not null default false,
  emergency boolean not null default false,
  listing_id text,
  is_demo boolean not null default false,
  is_test boolean not null default false,
  verified boolean not null default false,
  on_duty boolean not null default true,
  rating_count integer not null default 0,
  rating_mean numeric not null default 0,
  created_at timestamptz not null default now()
);
create unique index organizations_email_key on public.organizations (lower(email));

-- ---------------------------------------------------------------- volunteers
create table public.volunteers (
  id text primary key default public.rid('vol-'),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  org_id text not null references public.organizations (id) on delete cascade,
  name text not null,
  phone text not null,
  phone_key text not null,
  area text not null default '',
  lat double precision not null,
  lng double precision not null,
  skills text[] not null default '{}',
  animals text[] not null default '{}',
  vehicle text not null default 'none' check (vehicle in ('none', 'bike', 'car', 'van')),
  days text[] not null default '{}',
  from_time text not null default '09:00',
  to_time text not null default '18:00',
  languages text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  on_shift boolean not null default false,
  reliability numeric not null default 0.7,
  created_at timestamptz not null default now()
);
create unique index volunteers_phone_key on public.volunteers (phone_key);
create index volunteers_org on public.volunteers (org_id);

-- ---------------------------------------------------------------- cases
create table public.cases (
  id text primary key default public.rid('c-'),
  animal_id text not null default public.rid('a-'),
  reported_at timestamptz not null default now(),
  species text not null check (species in ('dog', 'cat', 'cow', 'bird', 'snake', 'other')),
  label text not null default '',
  description text not null default '',
  photo_path text,
  thumb_path text,
  lat double precision,
  lng double precision,
  landmark text not null default '',
  status text not null default 'submitted' check (status in (
    'submitted', 'under_review', 'verified', 'offered', 'accepted', 'volunteer_assigned',
    'on_the_way', 'arrived', 'rescued', 'closed', 'unaccepted', 'flagged_fake', 'merged')),
  urgency text not null check (urgency in ('CRITICAL', 'HIGH', 'WATCH', 'LOW')),
  confidence numeric not null default 0,
  parameters jsonb not null default '[]'::jsonb,
  summary text not null default '',
  first_aid_script_id text not null default '',
  service_type text not null default 'NGO',
  ai jsonb,
  verification jsonb,
  possible_duplicate_of jsonb,
  needs_human_confirm boolean not null default false,
  ai_unavailable boolean not null default false,
  citizen_name text,
  citizen_phone text,
  tracking_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  dispatch jsonb,
  offer_radius_km numeric,
  accepted_by_org_id text references public.organizations (id) on delete set null,
  rescuer_id text references public.volunteers (id) on delete set null,
  volunteer_response text check (volunteer_response in ('pending', 'accepted')),
  start_lat double precision,
  start_lng double precision,
  accepted_at timestamptz,
  eta_seconds integer,
  eta_minutes integer,
  outcome text check (outcome in ('rescued', 'handed_to_vet')),
  channel text not null default 'web',
  version integer not null default 0,
  updated_at timestamptz not null default now()
);
create index cases_status_reported on public.cases (status, reported_at);
create index cases_org on public.cases (accepted_by_org_id);
create index cases_rescuer on public.cases (rescuer_id);
-- A volunteer can hold only one active task. The database enforces it, so two assignments cannot both win.
create unique index one_active_task_per_volunteer on public.cases (rescuer_id)
  where rescuer_id is not null and status in ('volunteer_assigned', 'on_the_way', 'arrived');

-- ---------------------------------------------------------------- reports (one per citizen report, a case can hold several)
create table public.reports (
  id text primary key default public.rid('r-'),
  case_id text not null references public.cases (id) on delete cascade,
  animal_id text not null,
  channel text not null default 'web',
  description text not null default '',
  photo_name text,
  photo_path text,
  thumb_path text,
  lat double precision,
  lng double precision,
  landmark text not null default '',
  citizen_name text,
  citizen_phone text,
  ai_photo_matches boolean,
  fingerprint jsonb,
  merged_from jsonb,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index reports_case on public.reports (case_id, created_at);

-- ---------------------------------------------------------------- offers
create table public.offers (
  id text primary key default public.rid('of-'),
  case_id text not null references public.cases (id) on delete cascade,
  org_id text not null references public.organizations (id) on delete cascade,
  rank integer,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'passed', 'timeout', 'cancelled')),
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decline_reason text,
  radius_km numeric not null default 0,
  distance_km numeric,
  decided_at timestamptz,
  manual boolean not null default false,
  passed_from text,
  score numeric,
  why text,
  seen_at timestamptz,
  wave integer
);
create index offers_case_org on public.offers (case_id, org_id);
create index offers_org_status on public.offers (org_id, status);
create index offers_pending_expiry on public.offers (expires_at) where status = 'pending';
create unique index offers_one_accepted on public.offers (case_id) where status = 'accepted';
create unique index offers_one_pending_per_org on public.offers (case_id, org_id) where status = 'pending';

-- ---------------------------------------------------------------- timeline, notifications, messages
create table public.timeline_events (
  id bigint generated always as identity primary key,
  case_id text not null references public.cases (id) on delete cascade,
  at timestamptz not null default now(),
  event text not null,
  actor text,
  internal boolean not null default false
);
create index timeline_case_at on public.timeline_events (case_id, at);

create table public.notifications (
  id text primary key default public.rid('n-'),
  audience text not null check (audience in ('citizen', 'ngo', 'volunteer', 'admin')),
  recipient_id text,
  case_id text not null references public.cases (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  read boolean not null default false,
  call_phone text
);
create index notifications_audience on public.notifications (audience, recipient_id, created_at desc);
create index notifications_case on public.notifications (case_id);

create table public.messages (
  id text primary key default public.rid('m-'),
  case_id text not null references public.cases (id) on delete cascade,
  from_role text not null check (from_role in ('citizen', 'volunteer')),
  name text not null default '',
  text text not null,
  created_at timestamptz not null default now()
);
create index messages_case on public.messages (case_id, created_at);

-- ---------------------------------------------------------------- hospital listings (public phone directory, 112 rows)
create table public.hospital_listings (
  id text primary key,
  name text not null,
  original_name text,
  type text not null,
  area text,
  zone text,
  address text,
  pincode text,
  lat double precision,
  lng double precision,
  citywide boolean not null default false,
  primary_phone text,
  phones text[] not null default '{}',
  open_24x7 boolean not null default false,
  open_24x7_claimed boolean not null default false,
  emergency boolean not null default false,
  emergency_note text,
  ambulance_mentioned boolean not null default false,
  ambulance_note text,
  species_handled text[] not null default '{}',
  species_tags text[] not null default '{}',
  services text[] not null default '{}',
  hours text,
  website text,
  rating numeric,
  rating_count integer,
  rating_source text,
  suitability_score numeric,
  top_in_zone boolean not null default false,
  overall_top10 boolean not null default false,
  date_checked text,
  source_urls text[] not null default '{}',
  label text not null default '',
  same_name_as_another boolean not null default false,
  hidden boolean not null default false
);

-- ---------------------------------------------------------------- settings (one row) and AI call log
create table public.settings (
  id integer primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.settings (id, data) values (1, '{}'::jsonb);

create table public.ai_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  route text not null,
  ok boolean not null,
  model text,
  ms integer,
  reason text
);
create index ai_calls_at on public.ai_calls (at desc);
