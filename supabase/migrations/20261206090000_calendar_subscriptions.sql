-- Calendar feed subscriptions: an ICS URL the app re-imports on demand and
-- periodically while the calendar is open. Imported events link back to their
-- subscription and are replaced on every refresh.

create table public.calendar_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  -- Private feed URLs can act like passwords; RLS keeps them owner-only.
  url text not null check (url ~* '^https://' and char_length(url) <= 2000),
  course_id uuid,
  kind text not null default 'personal' check (kind in ('lecture', 'tutorial', 'lab', 'exam', 'quiz', 'assignment', 'presentation', 'study', 'office_hours', 'university', 'personal', 'holiday')),
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 500),
  event_count integer not null default 0 check (event_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, url),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);
create index calendar_subscriptions_user_idx on public.calendar_subscriptions (user_id);

create trigger calendar_subscriptions_updated_at before update on public.calendar_subscriptions for each row execute function public.set_updated_at();
alter table public.calendar_subscriptions enable row level security;
create policy "calendar_subscriptions: owner can read" on public.calendar_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "calendar_subscriptions: owner can insert" on public.calendar_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "calendar_subscriptions: owner can update" on public.calendar_subscriptions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "calendar_subscriptions: owner can delete" on public.calendar_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.calendar_subscriptions from anon;

alter table public.calendar_events add column subscription_id uuid;
alter table public.calendar_events
  add constraint calendar_events_subscription_fk foreign key (subscription_id, user_id)
  references public.calendar_subscriptions (id, user_id) on delete cascade;
create index calendar_events_subscription_idx on public.calendar_events (subscription_id) where subscription_id is not null;
