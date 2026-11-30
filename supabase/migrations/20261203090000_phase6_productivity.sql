-- Academia · Phase 6 productivity and intelligence
-- Planned study sessions (from the planner or added by hand), focus-timer
-- sessions (actual study time), and in-app notifications. Planner settings
-- live on user_preferences.

alter table public.user_preferences
  add column planner_settings jsonb not null default '{}'::jsonb check (jsonb_typeof(planner_settings) = 'object'),
  add column notification_settings jsonb not null default '{}'::jsonb check (jsonb_typeof(notification_settings) = 'object');

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  task_id uuid,
  assessment_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  session_date date not null,
  start_time time not null,
  end_time time not null,
  status text not null default 'planned' check (status in ('planned', 'done', 'skipped')),
  source text not null default 'manual' check (source in ('manual', 'planner')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ends_after_start check (end_time > start_time),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade,
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  foreign key (assessment_id, user_id) references public.assessments (id, user_id) on delete set null (assessment_id)
);
create index study_sessions_user_idx on public.study_sessions (user_id, session_date);

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  task_id uuid,
  study_session_id uuid,
  mode text not null default 'pomodoro' check (mode in ('pomodoro', 'deep_work', 'stopwatch')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  -- Focused minutes, excluding pauses.
  focus_minutes numeric(7, 2) not null check (focus_minutes >= 0 and focus_minutes <= 1440),
  interruptions smallint not null default 0 check (interruptions between 0 and 1000),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ends_after_start check (ended_at >= started_at),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id)
);
create index focus_sessions_user_idx on public.focus_sessions (user_id, started_at desc);

-- Parent key for focus → planned session links.
alter table public.study_sessions add constraint study_sessions_id_user_key unique (id, user_id);
alter table public.focus_sessions add constraint focus_sessions_study_session_fk
  foreign key (study_session_id, user_id) references public.study_sessions (id, user_id) on delete set null (study_session_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('deadline', 'exam', 'review', 'overdue', 'attendance', 'plan', 'briefing', 'system')),
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 1000),
  href text check (href is null or href ~ '^/[A-Za-z0-9/_?=&%.:-]*$'),
  -- One notification per event (e.g. "exam:<id>:3d"), so regenerating never duplicates.
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['study_sessions', 'focus_sessions', 'notifications'] loop
    execute format('create trigger %1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%1$I enable row level security', t);
    execute format('create policy "%1$s: owner can read" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can insert" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can update" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can delete" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%1$I from anon', t);
  end loop;
end;
$$;

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('tutor', 'studio', 'syllabus_import', 'timetable_import', 'flashcard_generation', 'question_generation', 'answer_estimate', 'briefing', 'plan_advice'));
