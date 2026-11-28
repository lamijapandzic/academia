-- Academia · Phase 1 foundation
-- Profiles, preferences, academic years, semesters, courses, instructors,
-- course schedules and avatar storage. Every table is owned by a single user
-- and protected by Row Level Security.

set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  avatar_path text check (char_length(avatar_path) <= 512),
  university text check (char_length(university) <= 160),
  faculty text check (char_length(faculty) <= 160),
  degree_program text check (char_length(degree_program) <= 160),
  academic_year smallint check (academic_year between 1 and 12),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'bs', 'tr')),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  grading_system text not null default 'percentage'
    check (grading_system in ('percentage', 'gpa_4', 'ects', 'letter', 'points', 'custom')),
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_preferences: UI and study preferences (1:1 with profiles)
-- ---------------------------------------------------------------------------
create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  accent_color text not null default 'sage' check (accent_color in ('sage', 'slate', 'clay', 'ink', 'plum', 'ochre')),
  density text not null default 'comfortable' check (density in ('comfortable', 'compact')),
  sidebar_collapsed boolean not null default false,
  current_semester_id uuid,
  pinned_course_ids uuid[] not null default '{}',
  navigation jsonb not null default '{"order": {}, "hidden": [], "pinned": []}'::jsonb
    check (jsonb_typeof(navigation) = 'object'),
  dashboard_layout jsonb not null default '[]'::jsonb check (jsonb_typeof(dashboard_layout) = 'array'),
  academic_goals text[] not null default '{}',
  study_methods text[] not null default '{}',
  preferred_study_time text
    check (preferred_study_time in ('early_morning', 'morning', 'afternoon', 'evening', 'night')),
  weekly_study_hours smallint check (weekly_study_hours between 0 and 120),
  explanation_language text check (explanation_language in ('en', 'bs', 'tr')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pinned_courses_limit check (cardinality(pinned_course_ids) <= 20),
  constraint goals_limit check (cardinality(academic_goals) <= 20 and cardinality(study_methods) <= 20)
);

-- ---------------------------------------------------------------------------
-- academic_years
-- ---------------------------------------------------------------------------
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_year_dates check (end_date > start_date)
);
create index academic_years_user_idx on public.academic_years (user_id, start_date desc);

-- ---------------------------------------------------------------------------
-- semesters
-- ---------------------------------------------------------------------------
create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  academic_year_id uuid references public.academic_years (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  start_date date not null,
  end_date date not null,
  target_gpa numeric(5, 2) check (target_gpa >= 0 and target_gpa <= 100),
  notes text check (char_length(notes) <= 4000),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint semester_dates check (end_date > start_date),
  -- Composite key so child rows can prove they belong to the same owner.
  unique (id, user_id)
);
create index semesters_user_idx on public.semesters (user_id, start_date desc);

alter table public.user_preferences
  add constraint user_preferences_current_semester_fk
  foreign key (current_semester_id, user_id) references public.semesters (id, user_id)
  on delete set null (current_semester_id);

-- ---------------------------------------------------------------------------
-- courses
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  semester_id uuid not null,
  name text not null check (char_length(name) between 1 and 160),
  code text check (char_length(code) <= 40),
  description text check (char_length(description) <= 4000),
  credits numeric(5, 2) check (credits >= 0 and credits <= 60),
  credit_unit text not null default 'ECTS' check (credit_unit in ('ECTS', 'credits')),
  color text not null default 'sage'
    check (color in ('sage', 'slate', 'clay', 'ochre', 'plum', 'teal', 'stone', 'rose', 'moss', 'indigo')),
  category text check (char_length(category) <= 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  room text check (char_length(room) <= 120),
  learning_objectives text[] not null default '{}' check (cardinality(learning_objectives) <= 50),
  prerequisites text[] not null default '{}' check (cardinality(prerequisites) <= 50),
  textbooks text[] not null default '{}' check (cardinality(textbooks) <= 50),
  target_grade numeric(5, 2) check (target_grade >= 0 and target_grade <= 100),
  is_archived boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A course can only belong to a semester owned by the same user.
  foreign key (semester_id, user_id) references public.semesters (id, user_id) on delete cascade,
  unique (id, user_id)
);
create index courses_user_semester_idx on public.courses (user_id, semester_id, position);

-- ---------------------------------------------------------------------------
-- instructors (professors, TAs, …) per course
-- ---------------------------------------------------------------------------
create table public.instructors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  role text not null default 'professor'
    check (role in ('professor', 'lecturer', 'teaching_assistant', 'lab_instructor', 'other')),
  email text check (char_length(email) <= 200),
  office text check (char_length(office) <= 120),
  office_hours text check (char_length(office_hours) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index instructors_course_idx on public.instructors (user_id, course_id);

-- ---------------------------------------------------------------------------
-- course_schedules: weekly recurring sessions
-- ---------------------------------------------------------------------------
create table public.course_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  kind text not null default 'lecture' check (kind in ('lecture', 'tutorial', 'lab', 'seminar', 'office_hours')),
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null,
  location text check (char_length(location) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schedule_times check (end_time > start_time),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index course_schedules_user_idx on public.course_schedules (user_id, weekday, start_time);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger user_preferences_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();
create trigger academic_years_updated_at before update on public.academic_years for each row execute function public.set_updated_at();
create trigger semesters_updated_at before update on public.semesters for each row execute function public.set_updated_at();
create trigger courses_updated_at before update on public.courses for each row execute function public.set_updated_at();
create trigger instructors_updated_at before update on public.instructors for each row execute function public.set_updated_at();
create trigger course_schedules_updated_at before update on public.course_schedules for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New users get a profile and preferences row automatically.
-- security definer so the trigger can write to public tables from auth.users;
-- search_path is pinned to prevent hijacking.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_path)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
    left(new.raw_user_meta_data ->> 'avatar_url', 512)
  )
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security: owners only. `with check` prevents writing rows on
-- behalf of another user; composite foreign keys prevent attaching rows to
-- another user's parent records.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.academic_years enable row level security;
alter table public.semesters enable row level security;
alter table public.courses enable row level security;
alter table public.instructors enable row level security;
alter table public.course_schedules enable row level security;

create policy "profiles: owner can read" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: owner can insert" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles: owner can update" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "preferences: owner can read" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "preferences: owner can insert" on public.user_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "preferences: owner can update" on public.user_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

do $$
declare
  t text;
begin
  foreach t in array array['academic_years', 'semesters', 'courses', 'instructors', 'course_schedules'] loop
    execute format('create policy "%1$s: owner can read" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can insert" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can update" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can delete" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- Anonymous visitors have no access to workspace tables.
revoke all on public.profiles, public.user_preferences, public.academic_years, public.semesters,
  public.courses, public.instructors, public.course_schedules from anon;

-- ---------------------------------------------------------------------------
-- Storage: private avatar bucket. Objects live under "<user id>/…".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "avatars: owner can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
