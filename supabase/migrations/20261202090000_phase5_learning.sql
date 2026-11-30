-- Academia · Phase 5 intelligent learning
-- Flashcards with FSRS scheduling, practice questions and attempts, a mistake
-- journal and a per-course knowledge map. Mastery is computed from this
-- evidence in the app (deterministically), so no mastery table is stored.

-- ---------------------------------------------------------------------------
-- Knowledge map (created first: other tables point at concepts)
-- ---------------------------------------------------------------------------
create table public.knowledge_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade
);
create index knowledge_nodes_course_idx on public.knowledge_nodes (user_id, course_id, position);

-- "from" is a prerequisite of "to".
create table public.knowledge_edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_node_id uuid not null,
  to_node_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (from_node_id, to_node_id),
  constraint no_self_edge check (from_node_id <> to_node_id),
  foreign key (from_node_id, user_id) references public.knowledge_nodes (id, user_id) on delete cascade,
  foreign key (to_node_id, user_id) references public.knowledge_nodes (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Flashcards
-- ---------------------------------------------------------------------------
create table public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  desired_retention numeric(4, 3) not null default 0.9 check (desired_retention between 0.7 and 0.99),
  new_per_day smallint not null default 20 check (new_per_day between 0 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck_id uuid not null,
  node_id uuid,
  kind text not null default 'basic' check (kind in ('basic', 'reverse', 'cloze')),
  front text not null check (char_length(front) between 1 and 4000),
  back text not null default '' check (char_length(back) <= 4000),
  -- Cloze cards: which deletion (c1, c2…) this card asks for.
  cloze_index smallint check (cloze_index between 1 and 50),
  -- Cards generated together (a reverse pair, or the cloze deletions of one text).
  group_id uuid,
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  -- FSRS state
  state text not null default 'new' check (state in ('new', 'learning', 'review', 'relearning')),
  due timestamptz not null default now(),
  stability double precision not null default 0 check (stability >= 0),
  difficulty double precision not null default 0 check (difficulty between 0 and 10),
  reps integer not null default 0 check (reps >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  step smallint not null default 0 check (step >= 0),
  last_review timestamptz,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint cloze_has_index check (kind <> 'cloze' or cloze_index is not null),
  foreign key (deck_id, user_id) references public.flashcard_decks (id, user_id) on delete cascade,
  foreign key (node_id, user_id) references public.knowledge_nodes (id, user_id) on delete set null (node_id)
);
create index flashcards_due_idx on public.flashcards (user_id, deck_id, due) where not suspended;

create table public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  rating smallint not null check (rating between 1 and 4),
  state_before text not null check (state_before in ('new', 'learning', 'review', 'relearning')),
  elapsed_days double precision not null default 0 check (elapsed_days >= 0),
  scheduled_days double precision not null default 0 check (scheduled_days >= 0),
  stability double precision not null check (stability >= 0),
  difficulty double precision not null check (difficulty between 0 and 10),
  duration_ms integer check (duration_ms between 0 and 3600000),
  reviewed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.flashcards (id, user_id) on delete cascade
);
create index flashcard_reviews_user_idx on public.flashcard_reviews (user_id, reviewed_at desc);

-- ---------------------------------------------------------------------------
-- Practice
-- ---------------------------------------------------------------------------
create table public.practice_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  title text not null check (char_length(title) between 1 and 160),
  description text check (char_length(description) <= 2000),
  -- Mock exam settings: time limit in minutes (null = untimed), shuffle questions.
  time_limit_minutes smallint check (time_limit_minutes between 1 and 600),
  shuffle boolean not null default true,
  pass_percent numeric(5, 2) check (pass_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  set_id uuid not null,
  node_id uuid,
  kind text not null check (kind in ('single_choice', 'multiple_choice', 'true_false', 'numeric', 'short_text', 'free_response')),
  prompt text not null check (char_length(prompt) between 1 and 8000),
  -- [{ "id": "a", "text": "…", "correct": true }]
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) <= 12),
  -- numeric: { "value": 9.81, "tolerance": 0.05, "tolerance_type": "absolute"|"relative", "unit": "m/s²" }
  -- short_text: { "accepted": ["…"], "case_sensitive": false }
  -- free_response: { "model_answer": "…", "rubric": ["…"] }
  answer jsonb not null default '{}'::jsonb check (jsonb_typeof(answer) = 'object'),
  explanation text check (char_length(explanation) <= 8000),
  points numeric(6, 2) not null default 1 check (points > 0 and points <= 1000),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (set_id, user_id) references public.practice_sets (id, user_id) on delete cascade,
  foreign key (node_id, user_id) references public.knowledge_nodes (id, user_id) on delete set null (node_id)
);
create index questions_set_idx on public.questions (user_id, set_id, position);

create table public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  set_id uuid not null,
  mode text not null default 'practice' check (mode in ('practice', 'mock')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  -- Deterministic score over auto-graded questions; free responses are reported separately.
  score_points numeric(8, 2) check (score_points >= 0),
  max_points numeric(8, 2) check (max_points >= 0),
  pending_points numeric(8, 2) not null default 0 check (pending_points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (set_id, user_id) references public.practice_sets (id, user_id) on delete cascade
);

create table public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempt_id uuid not null,
  question_id uuid not null,
  response jsonb not null default '{}'::jsonb check (jsonb_typeof(response) = 'object'),
  -- correct / partial / incorrect are deterministic; self / ai are labelled estimates for free responses.
  outcome text not null check (outcome in ('correct', 'partial', 'incorrect', 'unanswered', 'pending', 'self_assessed', 'ai_estimated')),
  points_awarded numeric(8, 2) check (points_awarded >= 0),
  feedback text check (char_length(feedback) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id),
  foreign key (attempt_id, user_id) references public.test_attempts (id, user_id) on delete cascade,
  foreign key (question_id, user_id) references public.questions (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Mistake journal
-- ---------------------------------------------------------------------------
create table public.mistakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  node_id uuid,
  question_id uuid,
  source text not null default 'manual' check (source in ('manual', 'practice', 'flashcard', 'exam', 'assignment')),
  category text not null default 'conceptual'
    check (category in ('conceptual', 'calculation', 'careless', 'misread', 'memory', 'method', 'time', 'other')),
  topic text check (char_length(topic) <= 120),
  description text not null check (char_length(description) between 1 and 4000),
  correction text check (char_length(correction) <= 4000),
  prevention text check (char_length(prevention) <= 2000),
  occurred_on date not null default current_date,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id),
  foreign key (node_id, user_id) references public.knowledge_nodes (id, user_id) on delete set null (node_id),
  foreign key (question_id, user_id) references public.questions (id, user_id) on delete set null (question_id)
);
create index mistakes_user_idx on public.mistakes (user_id, course_id, occurred_on desc);

-- ---------------------------------------------------------------------------
-- Triggers and Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['knowledge_nodes', 'knowledge_edges', 'flashcard_decks', 'flashcards', 'flashcard_reviews',
                           'practice_sets', 'questions', 'test_attempts', 'question_attempts', 'mistakes'] loop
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

-- AI-generated study material and answer estimates are logged like other AI use.
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('tutor', 'studio', 'syllabus_import', 'timetable_import', 'flashcard_generation', 'question_generation', 'answer_estimate'));
