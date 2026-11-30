-- Academia · Phase 7 extended ecosystem
-- Reference manager and writing projects, lecture companion, opportunities,
-- portfolio (optionally public), student finance, and study groups (the first
-- data shared between users, with membership-based RLS).

-- ---------------------------------------------------------------------------
-- References and writing
-- ---------------------------------------------------------------------------
create table public."references" (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  type text not null default 'article' check (type in ('article', 'book', 'chapter', 'website', 'report', 'thesis', 'conference', 'other')),
  citation_key text not null check (citation_key ~ '^[A-Za-z0-9_:-]{1,60}$'),
  title text not null check (char_length(title) between 1 and 500),
  -- [{ "family": "Curie", "given": "Marie" }]
  authors jsonb not null default '[]'::jsonb check (jsonb_typeof(authors) = 'array' and jsonb_array_length(authors) <= 100),
  year smallint check (year between 1000 and 2100),
  container_title text check (char_length(container_title) <= 500),
  publisher text check (char_length(publisher) <= 300),
  edition text check (char_length(edition) <= 40),
  volume text check (char_length(volume) <= 40),
  issue text check (char_length(issue) <= 40),
  pages text check (char_length(pages) <= 40),
  doi text check (doi is null or doi ~* '^10\.\d{4,9}/\S+$'),
  url text check (url is null or url ~* '^https?://'),
  isbn text check (char_length(isbn) <= 20),
  accessed date,
  notes text check (char_length(notes) <= 4000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, citation_key),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);

create table public.writing_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  note_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'essay' check (kind in ('essay', 'report', 'lab_report', 'thesis', 'article', 'presentation', 'other')),
  target_words integer check (target_words between 1 and 200000),
  due_date date,
  citation_style text not null default 'apa' check (citation_style in ('apa', 'mla', 'chicago', 'harvard', 'ieee')),
  status text not null default 'planning' check (status in ('planning', 'drafting', 'revising', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete set null (note_id)
);

-- ---------------------------------------------------------------------------
-- Lecture companion
-- ---------------------------------------------------------------------------
create table public.lectures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  lecture_date date not null,
  audio_document_id uuid,
  note_id uuid,
  duration_seconds integer check (duration_seconds between 0 and 43200),
  transcript text check (char_length(transcript) <= 400000),
  -- [{ "t": 754, "label": "Definition of entropy", "kind": "bookmark" | "question" | "important" }]
  markers jsonb not null default '[]'::jsonb check (jsonb_typeof(markers) = 'array' and jsonb_array_length(markers) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete cascade,
  foreign key (audio_document_id, user_id) references public.documents (id, user_id) on delete set null (audio_document_id),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete set null (note_id)
);

-- Lecture recordings live in the documents bucket.
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/markdown',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'],
    file_size_limit = 104857600
where id = 'documents';
alter table public.documents drop constraint documents_size_bytes_check;
alter table public.documents add constraint documents_size_bytes_check check (size_bytes between 0 and 104857600);
alter table public.documents drop constraint documents_kind_check;
alter table public.documents add constraint documents_kind_check
  check (kind in ('lecture', 'textbook', 'syllabus', 'assignment', 'exam', 'notes', 'paper', 'recording', 'other'));

-- ---------------------------------------------------------------------------
-- Opportunities, portfolio, finance
-- ---------------------------------------------------------------------------
create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'internship' check (kind in ('scholarship', 'internship', 'exchange', 'job', 'research', 'competition', 'conference', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  organization text check (char_length(organization) <= 200),
  url text check (url is null or url ~* '^https?://'),
  location text check (char_length(location) <= 200),
  deadline date,
  status text not null default 'saved' check (status in ('saved', 'preparing', 'applied', 'interview', 'offer', 'accepted', 'rejected', 'withdrawn')),
  -- [{ "id": "…", "text": "CV", "done": true }]
  requirements jsonb not null default '[]'::jsonb check (jsonb_typeof(requirements) = 'array' and jsonb_array_length(requirements) <= 50),
  notes text check (char_length(notes) <= 4000),
  applied_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.portfolio_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  display_name text not null check (char_length(display_name) between 1 and 120),
  headline text check (char_length(headline) <= 200),
  bio text check (char_length(bio) <= 2000),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id),
  unique (slug)
);

create table public.portfolio_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  kind text not null default 'project' check (kind in ('project', 'achievement', 'certificate', 'publication', 'volunteering', 'experience')),
  title text not null check (char_length(title) between 1 and 200),
  summary text check (char_length(summary) <= 4000),
  role text check (char_length(role) <= 200),
  skills text[] not null default '{}' check (cardinality(skills) <= 30),
  -- [{ "label": "GitHub", "url": "https://…" }]
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 10),
  start_date date,
  end_date date,
  is_public boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dates_in_order check (end_date is null or start_date is null or end_date >= start_date),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'expense' check (kind in ('expense', 'income')),
  amount numeric(12, 2) not null check (amount > 0 and amount < 10000000),
  currency text not null default 'BAM' check (currency ~ '^[A-Z]{3}$'),
  category text not null check (char_length(category) between 1 and 60),
  description text check (char_length(description) <= 300),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_user_idx on public.expenses (user_id, occurred_on desc);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (char_length(category) between 1 and 60),
  monthly_limit numeric(12, 2) not null check (monthly_limit > 0 and monthly_limit < 10000000),
  currency text not null default 'BAM' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category, currency)
);

-- Owner-only tables.
do $$
declare
  t text;
begin
  foreach t in array array['references', 'writing_projects', 'lectures', 'opportunities', 'portfolio_profiles', 'portfolio_projects', 'expenses', 'budgets'] loop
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

-- Public portfolios: anyone may read a profile the owner made public, and the
-- projects the owner marked public under it. Nothing else is exposed.
grant select on public.portfolio_profiles, public.portfolio_projects to anon;
create policy "portfolio_profiles: public read" on public.portfolio_profiles for select to anon, authenticated using (is_public);
create policy "portfolio_projects: public read" on public.portfolio_projects for select to anon, authenticated
  using (is_public and exists (select 1 from public.portfolio_profiles p where p.user_id = portfolio_projects.user_id and p.is_public));

-- ---------------------------------------------------------------------------
-- Study groups (shared between members)
-- ---------------------------------------------------------------------------
create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) check (invite_code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null check (char_length(display_name) between 1 and 80),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  link_url text check (link_url is null or link_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index group_posts_group_idx on public.group_posts (group_id, created_at desc);

-- Membership check without recursive RLS.
create or replace function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
$$;

create trigger study_groups_updated_at before update on public.study_groups for each row execute function public.set_updated_at();
create trigger group_posts_updated_at before update on public.group_posts for each row execute function public.set_updated_at();
alter table public.study_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_posts enable row level security;
revoke all on public.study_groups, public.group_members, public.group_posts from anon;

create policy "study_groups: members read" on public.study_groups for select to authenticated using (owner_id = (select auth.uid()) or public.is_group_member(id));
create policy "study_groups: owner creates" on public.study_groups for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "study_groups: owner updates" on public.study_groups for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "study_groups: owner deletes" on public.study_groups for delete to authenticated using (owner_id = (select auth.uid()));

create policy "group_members: members read" on public.group_members for select to authenticated using (public.is_group_member(group_id));
-- Direct inserts only for the owner adding themselves; everyone else joins through join_group().
create policy "group_members: owner joins own group" on public.group_members for insert to authenticated
  with check (user_id = (select auth.uid()) and role = 'owner' and exists (select 1 from public.study_groups g where g.id = group_id and g.owner_id = (select auth.uid())));
create policy "group_members: leave or remove" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.study_groups g where g.id = group_id and g.owner_id = (select auth.uid())));

create policy "group_posts: members read" on public.group_posts for select to authenticated using (public.is_group_member(group_id));
create policy "group_posts: members post" on public.group_posts for insert to authenticated with check (user_id = (select auth.uid()) and public.is_group_member(group_id));
create policy "group_posts: author edits" on public.group_posts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "group_posts: author or owner deletes" on public.group_posts for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.study_groups g where g.id = group_id and g.owner_id = (select auth.uid())));

-- Join with an invite code. Returns the group id, or raises when the code is unknown.
create or replace function public.join_group(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select id into gid from public.study_groups where invite_code = upper(trim(p_code));
  if gid is null then raise exception 'invalid invite code' using errcode = 'P0002'; end if;
  insert into public.group_members (group_id, user_id, role, display_name)
  values (gid, auth.uid(), 'member', left(coalesce(nullif(trim(p_display_name), ''), 'Member'), 80))
  on conflict (group_id, user_id) do nothing;
  return gid;
end;
$$;
-- Create a group and add the creator as its owner in one step.
create or replace function public.create_group(p_name text, p_description text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.study_groups (owner_id, name, description) values (auth.uid(), left(trim(p_name), 120), nullif(left(trim(coalesce(p_description, '')), 1000), ''))
  returning id into gid;
  insert into public.group_members (group_id, user_id, role, display_name)
  values (gid, auth.uid(), 'owner', left(coalesce(nullif(trim(p_display_name), ''), 'Owner'), 80));
  return gid;
end;
$$;
revoke all on function public.create_group(text, text, text) from public, anon;
grant execute on function public.create_group(text, text, text) to authenticated;
revoke all on function public.join_group(text, text) from public, anon;
grant execute on function public.join_group(text, text) to authenticated;
revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;
grant select, insert, update, delete on public.study_groups, public.group_members, public.group_posts to authenticated;

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('tutor', 'studio', 'syllabus_import', 'timetable_import', 'flashcard_generation', 'question_generation', 'answer_estimate', 'briefing', 'plan_advice', 'writing_feedback', 'lecture_summary'));
