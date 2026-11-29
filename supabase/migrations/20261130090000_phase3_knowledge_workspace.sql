-- Academia · Phase 3 knowledge workspace
-- Documents (library + private storage bucket), notes with version history and
-- backlinks, and the formula library. Same ownership model as earlier phases:
-- user_id defaults to auth.uid(), owner-only RLS, and composite
-- (parent_id, user_id) foreign keys so no row can reference another user's data.

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  -- Object path in the private "documents" bucket: "<user id>/<document id>/<file name>".
  file_path text check (char_length(file_path) <= 512),
  file_name text check (char_length(file_name) <= 255),
  mime_type text check (char_length(mime_type) <= 120),
  size_bytes bigint check (size_bytes between 0 and 26214400),
  page_count integer check (page_count between 0 and 10000),
  kind text not null default 'other'
    check (kind in ('lecture', 'textbook', 'syllabus', 'assignment', 'exam', 'notes', 'paper', 'other')),
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed')),
  error text check (char_length(error) <= 500),
  -- Plain text extracted in the browser (PDF text layer / text files) for keyword search.
  extracted_text text check (char_length(extracted_text) <= 400000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint file_path_owned check (file_path is null or split_part(file_path, '/', 1) = user_id::text),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);
create index documents_user_idx on public.documents (user_id, course_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  document_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  -- Rich-text document (Tiptap / ProseMirror JSON).
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb check (jsonb_typeof(content) = 'object'),
  -- Plain-text projection of content, for search and previews.
  content_text text not null default '' check (char_length(content_text) <= 400000),
  template text check (char_length(template) <= 40),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete set null (document_id)
);
create index notes_user_idx on public.notes (user_id, course_id, updated_at desc);

create table public.note_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  content_text text not null default '' check (char_length(content_text) <= 400000),
  reason text not null default 'autosave' check (reason in ('autosave', 'manual', 'restore')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade
);
create index note_versions_note_idx on public.note_versions (user_id, note_id, created_at desc);

-- Directed links between notes ([[Note title]] references), rebuilt on save.
create table public.note_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_note_id uuid not null,
  target_note_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_note_id, target_note_id),
  constraint no_self_link check (source_note_id <> target_note_id),
  foreign key (source_note_id, user_id) references public.notes (id, user_id) on delete cascade,
  foreign key (target_note_id, user_id) references public.notes (id, user_id) on delete cascade
);
create index note_links_target_idx on public.note_links (user_id, target_note_id);

-- ---------------------------------------------------------------------------
-- Formula library
-- ---------------------------------------------------------------------------
create table public.formulas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  latex text not null check (char_length(latex) between 1 and 4000),
  description text check (char_length(description) <= 2000),
  -- [{ "symbol": "v", "meaning": "velocity", "unit": "m/s" }]
  variables jsonb not null default '[]'::jsonb check (jsonb_typeof(variables) = 'array' and jsonb_array_length(variables) <= 40),
  example text check (char_length(example) <= 4000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  is_favorite boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (course_id, user_id) references public.courses (id, user_id) on delete set null (course_id)
);
create index formulas_user_idx on public.formulas (user_id, course_id, position);

-- ---------------------------------------------------------------------------
-- Triggers and Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['documents', 'notes', 'note_versions', 'note_links', 'formulas'] loop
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

-- ---------------------------------------------------------------------------
-- Storage: private documents bucket. Objects live under "<user id>/…" and are
-- read through short-lived signed URLs.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents', 'documents', false, 26214400,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/markdown',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation']
)
on conflict (id) do nothing;

create policy "documents: owner can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
