# Database schema

PostgreSQL on Supabase. Source of truth: `supabase/migrations/`. Tables are introduced as their features ship; the full roadmap of tables is at the end.

## Phase 1 tables

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  AUTH_USERS ||--|| USER_PREFERENCES : "user_id"
  AUTH_USERS ||--o{ ACADEMIC_YEARS : owns
  AUTH_USERS ||--o{ SEMESTERS : owns
  ACADEMIC_YEARS |o--o{ SEMESTERS : groups
  SEMESTERS ||--o{ COURSES : contains
  COURSES ||--o{ INSTRUCTORS : has
  COURSES ||--o{ COURSE_SCHEDULES : "meets at"
  SEMESTERS |o--o{ USER_PREFERENCES : "current_semester_id"

  PROFILES {
    uuid id PK
    text full_name
    text avatar_path
    text university
    text faculty
    text degree_program
    smallint academic_year
    text preferred_language
    text timezone
    text grading_system
    timestamptz onboarding_completed_at
  }
  USER_PREFERENCES {
    uuid user_id PK
    text theme
    text accent_color
    text density
    bool sidebar_collapsed
    uuid current_semester_id FK
    uuid_array pinned_course_ids
    jsonb navigation
    jsonb dashboard_layout
    text_array academic_goals
    text_array study_methods
    text preferred_study_time
    smallint weekly_study_hours
    text explanation_language
  }
  ACADEMIC_YEARS {
    uuid id PK
    uuid user_id FK
    text name
    date start_date
    date end_date
  }
  SEMESTERS {
    uuid id PK
    uuid user_id FK
    uuid academic_year_id FK
    text name
    date start_date
    date end_date
    numeric target_gpa
    text notes
    bool is_archived
  }
  COURSES {
    uuid id PK
    uuid user_id FK
    uuid semester_id FK
    text name
    text code
    numeric credits
    text credit_unit
    text color
    text category
    text_array tags
    text room
    text_array learning_objectives
    text_array prerequisites
    text_array textbooks
    numeric target_grade
    bool is_archived
    int position
  }
  INSTRUCTORS {
    uuid id PK
    uuid user_id FK
    uuid course_id FK
    text name
    text role
    text email
    text office
    text office_hours
  }
  COURSE_SCHEDULES {
    uuid id PK
    uuid user_id FK
    uuid course_id FK
    text kind
    smallint weekday
    time start_time
    time end_time
    text location
  }
```

Every table also has `created_at` and `updated_at` (maintained by a trigger).

### Conventions

- UUID primary keys (`gen_random_uuid()`).
- `user_id uuid not null default auth.uid() references auth.users on delete cascade` on every owned table — deleting the auth user deletes everything.
- Child tables reference parents with **composite foreign keys** `(parent_id, user_id) → parent(id, user_id)`, so a row can never point at another user's record even if a client crafts the request.
- `check` constraints bound text lengths, array sizes and enumerations (mirrored in the Zod schemas).
- Indexes on `(user_id, …)` matching the common orderings.

### Row Level Security

All tables: RLS enabled; policies for the `authenticated` role only:

| Operation | Rule |
| --- | --- |
| select / update / delete | `auth.uid() = user_id` (`id` for `profiles`) |
| insert / update new row | `with check (auth.uid() = user_id)` |

`anon` has no privileges on workspace tables. `profiles` and `user_preferences` have no delete policy (they are removed with the auth user).

### Triggers and functions

- `set_updated_at()` — `before update` on every table.
- `handle_new_user()` — `after insert on auth.users`; creates `profiles` and `user_preferences`. `security definer` with `search_path = ''`.

### Storage

Bucket `avatars`: private, 2 MB limit, PNG/JPEG/WebP. Objects must be under `<auth.uid()>/`. Read via signed URLs.

### Semantics

- Semester `start_date`/`end_date` are inclusive; `end_date > start_date`.
- `course_schedules.weekday` is ISO (1 = Monday … 7 = Sunday); times are wall-clock in the profile's `timezone`.
- Deleting a semester cascades to its courses, instructors and sessions, and clears `user_preferences.current_semester_id`.
- Archiving (`is_archived`) hides records from the active workspace without deleting history.

### Testing

`npm run test:db` creates a throwaway database, loads `supabase/tests/00_supabase_shim.sql` (minimal `auth`/`storage` stand-ins — never run against real Supabase), applies migrations and runs `10_rls.test.sql`, which asserts: signup trigger, owner isolation for reads/updates/deletes, spoofed `user_id` rejection, cross-user parent references rejected, storage folder isolation, anon denial, cascades and account deletion.

## Roadmap tables

Added in the phase that needs them (see [ROADMAP](ROADMAP.md)):

- **Phase 2:** `grading_schemes`, `assessment_categories`, `assessments`, `grades`, `grade_scenarios`, `calendar_events`, `tasks`, `subtasks`, `attendance_records`, `academic_goals`, `course_topics`
- **Phase 3:** `documents`, `notes`, `note_versions`, `note_links`, `formulas`
- **Phase 4:** `document_chunks`, `document_embeddings` (pgvector), `ai_conversations`, `ai_messages`, `ai_usage`
- **Phase 5:** `flashcard_decks`, `flashcards`, `flashcard_reviews`, `practice_tests`, `questions`, `test_attempts`, `question_attempts`, `mistakes`, `knowledge_nodes`, `knowledge_edges`, `mastery_records`
- **Phase 6:** `study_plans`, `study_sessions`, `focus_sessions`, `notifications`
- **Phase 7:** `references`, `opportunities`, `applications`, `portfolio_projects`, `expenses`, `budgets`, `study_groups`, `group_members`, `integrations`
- **Phase 8:** `audit_logs`
