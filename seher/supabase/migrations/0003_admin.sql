-- Phase 4: admin accounts, content registry with checksums, verification
-- bound to the exact text approved, and an audit log that names the actor.

-- ── Staff accounts managed by this app ───────────────────────────────────
-- Staff no longer depend on Supabase Auth: the admin panel authenticates
-- with its own scrypt password hashes and server-side sessions.
alter table staff drop constraint staff_user_id_fkey;
alter table staff alter column user_id set default gen_random_uuid();
alter table staff
  add column email text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column password_hash text not null check (password_hash like 'scrypt$%'),
  add column must_change_password boolean not null default true,
  add column failed_logins integer not null default 0 check (failed_logins >= 0),
  add column locked_until timestamptz,
  add column disabled_at timestamptz;

create table staff_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references staff (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);
create index staff_sessions_user on staff_sessions (user_id);
alter table staff_sessions enable row level security; -- no policies: service connection only

-- Actor for audit and reviews: a Supabase user, or the admin panel's staff
-- member, which the server sets per transaction with set_config('app.actor').
create function current_actor() returns uuid language sql stable as $$
  select coalesce(auth.uid(), nullif(current_setting('app.actor', true), '')::uuid)
$$;

-- is_staff() must also recognise app sessions and ignore disabled accounts.
create or replace function is_staff(min_role staff_role default 'editor') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = current_actor() and s.role >= min_role and s.disabled_at is null)
$$;

-- ── Content registry ─────────────────────────────────────────────────────
alter table content_items drop constraint content_items_kind_check;
alter table content_items
  add constraint content_items_kind_check check (kind in ('hadith', 'dua', 'event', 'template')),
  add column key text unique check (key ~ '^[a-z_]+:[a-z0-9-]+$'),
  add column title text,
  add column checksum text check (checksum ~ '^[0-9a-f]{64}$'),
  add column body jsonb;                     -- full content as shipped, for the reviewer

alter table verifications
  add column checksum text check (checksum ~ '^[0-9a-f]{64}$');
alter table verifications alter column reviewer_id set default current_actor();
create index verifications_item on verifications (item_id, at desc);

-- A changed text loses its approval: back to review, before anything else runs.
create function reset_review_on_change() returns trigger language plpgsql as $$
begin
  if new.checksum is distinct from old.checksum and old.status <> 'draft' then
    new.status := 'awaiting_verification';
  end if;
  return new;
end $$;
create trigger content_items_0_reset_on_change before update of checksum on content_items
  for each row execute function reset_review_on_change();

-- Approval must be for this exact text (checksum), by a reviewer.
create or replace function require_approval() returns trigger language plpgsql as $$
begin
  if new.status in ('verified', 'published') and not exists (
    select 1 from verifications v
     where v.item_id = new.id and v.decision = 'approve'
       and v.checksum is not distinct from new.checksum
       and v.at = (select max(v2.at) from verifications v2 where v2.item_id = new.id and v2.checksum is not distinct from new.checksum)
  ) then
    raise exception 'content % has no approving verification for this text', coalesce(new.key, new.id::text);
  end if;
  return new;
end $$;
-- Also when the checksum changes together with the status.
drop trigger content_items_require_approval on content_items;
create trigger content_items_require_approval before insert or update of status, checksum on content_items
  for each row execute function require_approval();

create function verifier_must_be_reviewer() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from staff s where s.user_id = new.reviewer_id and s.role >= 'reviewer' and s.disabled_at is null) then
    raise exception 'reviews require an active reviewer account';
  end if;
  if new.decision <> 'approve' and coalesce(length(trim(new.note)), 0) = 0 then
    raise exception 'a rejection needs a note';
  end if;
  return new;
end $$;
create trigger verifications_reviewer before insert on verifications
  for each row execute function verifier_must_be_reviewer();
-- Reviews are a permanent record.
create function forbid_change() returns trigger language plpgsql as $$
begin raise exception '% rows are append-only', tg_table_name; end $$;
create trigger verifications_append_only before update or delete on verifications
  for each row execute function forbid_change();

-- ── Event dates: confirming a date that had no row yet also reschedules ──
create or replace function cancel_jobs_on_date_change() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.gregorian_date is distinct from old.gregorian_date or new.status is distinct from old.status then
    update notification_jobs j set state = 'cancelled', last_error = 'event date changed'
      from devices d join locations l on l.id = d.location_id
     where j.device_id = d.id and l.country = new.country
       and j.event_slug = new.event_slug and j.hijri_year = new.hijri_year and j.state = 'pending';
    update devices d set planned_at = null
      from locations l where l.id = d.location_id and l.country = new.country;
  end if;
  return new;
end $$;
create trigger event_occurrences_reschedule_insert after insert on event_occurrences
  for each row execute function cancel_jobs_on_date_change();

-- ── Audit: who did what ──────────────────────────────────────────────────
alter table audit_log alter column actor set default null;
create or replace function audit() returns trigger language plpgsql security definer set search_path = public as $$
declare
  b jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'password_hash' end;
  a jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'password_hash' end;
begin
  insert into audit_log (table_name, row_id, actor, action, before, after)
  values (tg_table_name,
          coalesce(a->>'key', b->>'key', a->>'id', b->>'id', a->>'user_id', b->>'user_id', ''),
          current_actor(), tg_op, b, a);
  return coalesce(new, old);
end $$;
create trigger verifications_audit after insert on verifications for each row execute function audit();
create trigger staff_audit after insert or delete or update of role, email, password_hash, disabled_at on staff
  for each row execute function audit();
-- The audit log itself is append-only.
create trigger audit_log_append_only before update or delete on audit_log
  for each row execute function forbid_change();
create index audit_log_at on audit_log (at desc);
