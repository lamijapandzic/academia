-- Academia · Phase 2 academic management
-- Grades (schemes, categories, assessments, scenarios), tasks (subtasks,
-- dependencies), calendar events, attendance (policies, records) and goals.
-- Same ownership model as Phase 1: user_id defaults to auth.uid(), owner-only
-- RLS, and composite (parent_id, user_id) foreign keys so no row can point at
-- another user's records.

-- Parents referenced by new composite keys.
alter table public.course_schedules add constraint course_schedules_id_user_key unique (id, user_id);

-- ---------------------------------------------------------------------------
-- Grades
-- ---------------------------------------------------------------------------
create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  mode text not null default 'weighted' check (mode in ('weighted', 'points')),
  pass_percent numeric(5, 2) not null default 50 check (pass_percent between 0 and 100),
  scale jsonb not null default '[]'::jsonb check (jsonb_typeof(scale) = 'array' and jsonb_array_length(scale) <= 30),
  pass_fail boolean not null default false,
  counts_toward_gpa boolean not null default true,
  manual_final_percent numeric(6, 2) check (manual_final_percent between 0 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);

create table public.assessment_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  weight numeric(6, 2) not null default 0 check (weight between 0 and 100),
  drop_lowest smallint not null default 0 check (drop_lowest between 0 and 50),
  is_bonus boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index assessment_categories_course_idx on public.assessment_categories (user_id, course_id, position);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  category_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null default 'assignment'
    check (kind in ('exam', 'midterm', 'quiz', 'assignment', 'project', 'presentation', 'lab', 'participation', 'other')),
  max_points numeric(8, 2) not null default 100 check (max_points > 0 and max_points <= 100000),
  earned_points numeric(8, 2) check (earned_points >= 0 and earned_points <= 100000),
  status text not null default 'pending' check (status in ('pending', 'graded', 'excused')),
  due_date date,
  due_time time,
  min_required_percent numeric(5, 2) check (min_required_percent between 0 and 100),
  location text check (char_length(location) <= 120),
  notes text check (char_length(notes) <= 2000),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint graded_has_points check (status <> 'graded' or earned_points is not null),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.assessment_categories (id, user_id) on delete cascade
);
create index assessments_course_idx on public.assessments (user_id, course_id, position);
create index assessments_due_idx on public.assessments (user_id, due_date) where due_date is not null;

create table public.grade_scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object'),
  target_percent numeric(5, 2) check (target_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index grade_scenarios_course_idx on public.grade_scenarios (user_id, course_id);

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  assessment_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 8000),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'waiting', 'completed', 'submitted')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  due_time time,
  estimated_minutes integer check (estimated_minutes between 0 and 100000),
  actual_minutes integer check (actual_minutes between 0 and 100000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  progress smallint check (progress between 0 and 100),
  submission_url text check (char_length(submission_url) <= 2000 and submission_url ~* '^https?://'),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  completed_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id),
  foreign key (assessment_id, user_id) references public.assessments (id, user_id) on delete set null (assessment_id)
);
create index tasks_user_due_idx on public.tasks (user_id, due_date);
create index tasks_course_idx on public.tasks (user_id, course_id);

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);
create index subtasks_task_idx on public.subtasks (user_id, task_id, position);

create table public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  depends_on_task_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint no_self_dependency check (task_id <> depends_on_task_id),
  unique (task_id, depends_on_task_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (depends_on_task_id, user_id) references public.tasks (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Calendar
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  kind text not null default 'personal'
    check (kind in ('lecture', 'tutorial', 'lab', 'exam', 'quiz', 'assignment', 'presentation', 'study', 'office_hours', 'university', 'personal', 'holiday')),
  title text not null check (char_length(title) between 1 and 200),
  location text check (char_length(location) <= 200),
  notes text check (char_length(notes) <= 4000),
  start_date date not null,
  end_date date not null,
  start_time time,
  end_time time,
  all_day boolean not null default false,
  recurrence jsonb check (recurrence is null or (jsonb_typeof(recurrence) = 'object' and recurrence ->> 'freq' in ('daily', 'weekly', 'monthly'))),
  exdates date[] not null default '{}' check (cardinality(exdates) <= 500),
  external_uid text check (char_length(external_uid) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_dates check (end_date >= start_date),
  constraint event_times check (all_day or (start_time is not null and end_time is not null and end_time > start_time)),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index calendar_events_user_date_idx on public.calendar_events (user_id, start_date);
create unique index calendar_events_external_uid_idx on public.calendar_events (user_id, external_uid) where external_uid is not null;

-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------
create table public.attendance_policies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  min_percent numeric(5, 2) check (min_percent between 0 and 100),
  max_absences smallint check (max_absences between 0 and 500),
  tracked_kinds text[] not null default '{}'
    check (tracked_kinds <@ array['lecture', 'tutorial', 'lab', 'seminar', 'office_hours']::text[]),
  late_counts_as_absence boolean not null default false,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  schedule_id uuid,
  session_date date not null,
  kind text not null default 'lecture' check (kind in ('lecture', 'tutorial', 'lab', 'seminar', 'office_hours')),
  status text not null check (status in ('present', 'absent', 'late', 'excused', 'cancelled')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade,
  foreign key (schedule_id, user_id) references public.course_schedules (id, user_id) on delete set null (schedule_id)
);
create index attendance_records_course_idx on public.attendance_records (user_id, course_id, session_date);
create unique index attendance_records_session_idx on public.attendance_records (schedule_id, session_date) where schedule_id is not null;

-- ---------------------------------------------------------------------------
-- Goals
-- ---------------------------------------------------------------------------
create table public.academic_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null
    check (type in ('target_gpa', 'target_course_grade', 'weekly_study_hours', 'exam_preparation', 'assignment_completion',
                    'skill_development', 'course_mastery', 'credit_completion', 'custom')),
  title text not null check (char_length(title) between 1 and 160),
  semester_id uuid,
  course_id uuid,
  target_value numeric(8, 2) check (target_value >= 0),
  manual_progress numeric(8, 2) check (manual_progress >= 0),
  deadline date,
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  milestones jsonb not null default '[]'::jsonb check (jsonb_typeof(milestones) = 'array' and jsonb_array_length(milestones) <= 50),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (semester_id, user_id) references public.semesters (id, user_id) on delete set null (semester_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);
create index academic_goals_user_idx on public.academic_goals (user_id, status);

-- ---------------------------------------------------------------------------
-- Triggers and Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['grading_schemes', 'assessment_categories', 'assessments', 'grade_scenarios', 'tasks', 'subtasks',
                           'task_dependencies', 'calendar_events', 'attendance_policies', 'attendance_records', 'academic_goals'] loop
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
