-- Seher: initial schema. Tested against PostgreSQL 16 with supabase/tests/ (scripts/test-db.sh). Owner-only RLS on all personal data; religious
-- content is readable by everyone only when published, writable only by staff.

create extension if not exists pgcrypto;

-- ── Enums ────────────────────────────────────────────────────────────────
create type content_status as enum ('draft', 'awaiting_verification', 'verified', 'published', 'archived');
create type evidence_type  as enum ('quran', 'sahih', 'hasan', 'disputed', 'scholarly', 'local');
create type date_status    as enum ('estimated', 'announced', 'confirmed');
create type prayer_source  as enum ('izbih', 'diyanet', 'calculated');
create type staff_role     as enum ('editor', 'reviewer', 'admin');
create type job_state      as enum ('pending', 'sending', 'sent', 'failed', 'cancelled');

-- ── Staff & helpers ──────────────────────────────────────────────────────
create table staff (
  user_id uuid primary key references auth.users on delete cascade,
  role staff_role not null,
  display_name text not null,
  created_at timestamptz not null default now()
);
alter table staff enable row level security;

create function is_staff(min_role staff_role default 'editor') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.role >= min_role)
$$;

create policy staff_self_read on staff for select using (user_id = auth.uid() or is_staff('admin'));
create policy staff_admin_write on staff for all using (is_staff('admin')) with check (is_staff('admin'));

create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ── Reference data ───────────────────────────────────────────────────────
create table countries (
  code char(2) primary key check (code in ('BA', 'TR')),
  calendar_authority text not null           -- 'IZ u BiH' | 'Diyanet İşleri Başkanlığı'
);

create table locations (
  id text primary key,
  country char(2) not null references countries,
  name text not null,
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  time_zone text not null,
  izbih_id integer,                          -- id in the IZ BiH vaktija dataset
  diyanet_id integer                         -- ilçe id in Diyanet Awqat Salah
);

create table prayer_days (
  location_id text not null references locations,
  date date not null,
  source prayer_source not null,
  fajr time not null, sunrise time not null, dhuhr time not null,
  asr time not null, maghrib time not null, isha time not null,
  fetched_at timestamptz not null default now(),
  primary key (location_id, date, source),
  check (fajr < sunrise and sunrise < dhuhr and dhuhr < asr and asr < maghrib and maghrib < isha)
);

-- ── Sources & religious content ──────────────────────────────────────────
create table sources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quran', 'hadith_collection', 'authority', 'scholarly')),
  title text not null,
  citation text not null
);

create table content_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('hadith', 'dua', 'event_text', 'reminder')),
  arabic text,
  transliteration text,
  source_id uuid references sources,
  reference text not null check (length(trim(reference)) > 0),
  grading text,                               -- e.g. 'sahih (Buhari)', 'hasan (Tirmizi)'
  evidence evidence_type not null,
  status content_status not null default 'draft',
  publish_on date,                            -- daily hadith/dua slot
  updated_at timestamptz not null default now()
);
create trigger content_items_touch before update on content_items for each row execute function touch_updated_at();

create table content_translations (
  item_id uuid not null references content_items on delete cascade,
  lang text not null check (lang in ('bs', 'tr')),
  body text not null,
  explanation text,
  status content_status not null default 'draft',
  updated_at timestamptz not null default now(),
  primary key (item_id, lang)
);
create trigger content_translations_touch before update on content_translations for each row execute function touch_updated_at();

create table verifications (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references content_items on delete cascade,
  reviewer_id uuid not null references staff(user_id) default auth.uid(),
  decision text not null check (decision in ('approve', 'reject', 'request_changes')),
  note text,
  at timestamptz not null default now()
);

-- Nothing becomes verified/published without an approving review by a reviewer.
create function require_approval() returns trigger language plpgsql as $$
begin
  if new.status in ('verified', 'published') and not exists (
    select 1 from verifications v where v.item_id = new.id and v.decision = 'approve'
  ) then
    raise exception 'content % has no approving verification', new.id;
  end if;
  return new;
end $$;
create trigger content_items_require_approval before insert or update of status on content_items
  for each row execute function require_approval();

-- ── Calendar ─────────────────────────────────────────────────────────────
create table event_types (
  slug text primary key,
  category text not null check (category in ('night', 'holiday', 'fasting', 'season', 'occasion')),
  content_id uuid references content_items
);

create table event_occurrences (
  id uuid primary key default gen_random_uuid(),
  event_slug text not null references event_types,
  country char(2) not null references countries,
  hijri_year integer not null,
  gregorian_date date not null,
  status date_status not null default 'estimated',
  authority_ref text,
  verified_by uuid references staff(user_id),
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (event_slug, country, hijri_year),
  check (status = 'estimated' or (authority_ref is not null and verified_by is not null and verified_at is not null))
);
create trigger event_occurrences_touch before update on event_occurrences for each row execute function touch_updated_at();

-- ── Users (optional accounts, Phase 3+) ──────────────────────────────────
create table profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  lang text not null default 'bs' check (lang in ('bs', 'tr')),
  location_id text references locations,
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on profiles for each row execute function touch_updated_at();

-- ── Devices & push (no account needed) ───────────────────────────────────
-- A device registers with a random secret it keeps locally; only its SHA-256
-- is stored. All access goes through the API with the service connection, so
-- anon/authenticated roles get no policies at all on these tables.
create table devices (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid references auth.users on delete set null,
  lang text not null default 'bs' check (lang in ('bs', 'tr')),
  location_id text not null references locations,
  prefs jsonb not null,                       -- validated by the API (zod schema)
  planned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create trigger devices_touch before update on devices for each row execute function touch_updated_at();

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references devices on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  expired_at timestamptz                      -- set on HTTP 404/410; never used again
);

create table notification_templates (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  event_slug text references event_types,
  offset_days integer not null,
  lang text not null check (lang in ('bs', 'tr')),
  body text not null,
  status content_status not null default 'draft',
  unique (category, event_slug, offset_days, lang)
);

create table notification_jobs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references devices on delete cascade,
  dedupe_key text not null unique,            -- device|category|ref|offset — prevents duplicates
  category text not null,
  event_slug text,
  hijri_year integer,
  send_at timestamptz not null,
  payload jsonb not null,
  state job_state not null default 'pending',
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notification_jobs_due on notification_jobs (coalesce(next_attempt_at, send_at)) where state = 'pending';
create trigger notification_jobs_touch before update on notification_jobs for each row execute function touch_updated_at();

create table notification_deliveries (
  id bigint generated always as identity primary key,
  job_id uuid not null references notification_jobs on delete cascade,
  subscription_id uuid not null references push_subscriptions on delete cascade,
  http_status integer,
  error text,
  at timestamptz not null default now()
);

-- A reviewer changed an event date → cancel pending reminders for it in that
-- country and mark the devices for re-planning.
create function cancel_jobs_on_date_change() returns trigger language plpgsql as $$
begin
  if new.gregorian_date is distinct from old.gregorian_date or new.status is distinct from old.status then
    update notification_jobs j set state = 'cancelled', last_error = 'event date changed'
      from devices d join locations l on l.id = d.location_id
     where j.device_id = d.id and l.country = new.country
       and j.event_slug = new.event_slug and j.hijri_year = new.hijri_year and j.state = 'pending';
    update devices d set planned_at = null
      from locations l where l.id = d.location_id and l.country = new.country;
  end if;
  return new;
end $$;
create trigger event_occurrences_reschedule after update on event_occurrences
  for each row execute function cancel_jobs_on_date_change();

-- ── Personal worship tracker (private) ───────────────────────────────────
create table worship_days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  prayers jsonb not null default '{}'::jsonb,
  fasted boolean not null default false,
  dhikr_count integer not null default 0 check (dhikr_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
create trigger worship_days_touch before update on worship_days for each row execute function touch_updated_at();

-- ── Audit log for religious content ──────────────────────────────────────
create table audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id text not null,
  actor uuid default auth.uid(),
  action text not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);

create function audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (table_name, row_id, action, before, after)
  values (tg_table_name, coalesce(new.id::text, old.id::text), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger content_items_audit after insert or update or delete on content_items for each row execute function audit();
create trigger event_occurrences_audit after insert or update or delete on event_occurrences for each row execute function audit();
create trigger notification_templates_audit after insert or update or delete on notification_templates for each row execute function audit();

-- ── Row level security ───────────────────────────────────────────────────
alter table countries enable row level security;
alter table locations enable row level security;
alter table prayer_days enable row level security;
alter table sources enable row level security;
alter table content_items enable row level security;
alter table content_translations enable row level security;
alter table verifications enable row level security;
alter table event_types enable row level security;
alter table event_occurrences enable row level security;
alter table profiles enable row level security;
alter table devices enable row level security;
alter table push_subscriptions enable row level security;
alter table notification_templates enable row level security;
alter table notification_jobs enable row level security;
alter table notification_deliveries enable row level security;
alter table worship_days enable row level security;
alter table audit_log enable row level security;

-- public reference data
create policy read_all on countries for select using (true);
create policy read_all on locations for select using (true);
create policy read_all on prayer_days for select using (true);
create policy read_all on sources for select using (true);
create policy read_all on event_types for select using (true);
create policy read_all on event_occurrences for select using (true);
create policy staff_write on locations for all using (is_staff()) with check (is_staff());
create policy staff_write on prayer_days for all using (is_staff()) with check (is_staff());
create policy staff_write on sources for all using (is_staff()) with check (is_staff());
create policy staff_write on event_types for all using (is_staff()) with check (is_staff());
-- only reviewers may change occurrence dates (verification)
create policy reviewer_write on event_occurrences for all using (is_staff('reviewer')) with check (is_staff('reviewer'));

-- religious content: published only, unless staff
create policy read_published on content_items for select using (status = 'published' or is_staff());
create policy staff_write on content_items for all using (is_staff()) with check (is_staff());
create policy read_published on content_translations for select using (status = 'published' or is_staff());
create policy staff_write on content_translations for all using (is_staff()) with check (is_staff());
create policy staff_write on notification_templates for all using (is_staff()) with check (is_staff());
create policy reviewers on verifications for all using (is_staff('reviewer')) with check (is_staff('reviewer') and reviewer_id = auth.uid());
create policy admins_read on audit_log for select using (is_staff('admin'));

-- personal data: owner only
create policy owner on profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy owner on worship_days for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- devices / push_subscriptions: no policies → only the service connection (API, scheduler).
-- Staff may inspect delivery tracking.
create policy staff_read on notification_jobs for select using (is_staff());
create policy staff_read on notification_deliveries for select using (is_staff());

insert into countries values ('BA', 'Islamska zajednica u Bosni i Hercegovini'), ('TR', 'Diyanet İşleri Başkanlığı');
