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

## Phase 2 tables

Migration `20261128120000_phase2_academic_management.sql`.

```mermaid
erDiagram
  COURSES ||--o| GRADING_SCHEMES : "graded by"
  COURSES ||--o{ ASSESSMENT_CATEGORIES : has
  ASSESSMENT_CATEGORIES ||--o{ ASSESSMENTS : contains
  COURSES ||--o{ GRADE_SCENARIOS : "what-if"
  COURSES |o--o{ TASKS : "optional"
  ASSESSMENTS |o--o{ TASKS : "optional"
  TASKS ||--o{ SUBTASKS : has
  TASKS ||--o{ TASK_DEPENDENCIES : "depends on"
  COURSES |o--o{ CALENDAR_EVENTS : "optional"
  COURSES ||--o| ATTENDANCE_POLICIES : has
  COURSES ||--o{ ATTENDANCE_RECORDS : has
  COURSE_SCHEDULES |o--o{ ATTENDANCE_RECORDS : "session"
  SEMESTERS |o--o{ ACADEMIC_GOALS : scope
  COURSES |o--o{ ACADEMIC_GOALS : scope
```

| Table | Purpose | Notable columns and rules |
| --- | --- | --- |
| `grading_schemes` | One per course | `mode` weighted/points, `pass_percent`, `scale` jsonb `[{min_percent, label, points}]`, `pass_fail`, `counts_toward_gpa`, `manual_final_percent` |
| `assessment_categories` | Weighted groups | `weight` 0–100, `drop_lowest`, `is_bonus` |
| `assessments` | Exams, assignments… | `max_points` > 0, `earned_points`, `status` pending/graded/excused (graded requires points), `due_date`/`due_time`, `min_required_percent` |
| `grade_scenarios` | Saved what-ifs | `overrides` jsonb `{assessment_id: percent}`, `target_percent` |
| `tasks` | Tasks and assignments | `status`, `priority`, `due_date`/`due_time`, estimates, `tags`, `progress`, `submission_url` (http/https only), `recurrence`; course and assessment links **set null** on delete |
| `subtasks` | Checklist items | cascade with the task |
| `task_dependencies` | "A depends on B" | unique pair, no self-dependency; cycles prevented in the app |
| `calendar_events` | Custom events | wall-clock `start_date`/`end_date`/`start_time`/`end_time`, `all_day`, `recurrence` jsonb (daily/weekly/monthly), `exdates`, `external_uid` (unique per user, for ICS de-duplication) |
| `attendance_policies` | One per course | `min_percent`, `max_absences`, `tracked_kinds`, `late_counts_as_absence` |
| `attendance_records` | One per session date | unique `(schedule_id, session_date)`; deleting a timetable session keeps history (schedule set null) |
| `academic_goals` | Goals | `type`, `target_value`, `manual_progress`, `milestones` jsonb, `status`; semester/course links set null |

Class sessions, exam dates and task deadlines are **not** copied into `calendar_events`; the calendar derives them from `course_schedules`, `assessments` and `tasks` so there is a single source of truth.

All Phase 2 tables use the same RLS policies and ownership rules as Phase 1. `supabase/tests/20_phase2_rls.test.sql` covers isolation, cross-user references, constraints and cascades. The local repository mirrors foreign-key behaviour through `src/lib/data/relations.ts`, and `entities.test.ts` parses the migrations to keep the two in sync.

## University integration (`20261129090000_university_integration.sql`)

No new tables; columns added to existing ones:

| Table | Columns |
| --- | --- |
| `profiles` | `university_id`, `program_code`, `curriculum_ref`, `enrollment_year`, `degree_track` (standard / double degree) |
| `courses` | `catalog_university`, `catalog_code`, `catalog_source_url` (https only), `syllabus_version`, `section`, `enrollment_status` (`in_progress` / `completed` / `withdrawn`), `official_grade` (transcript letter or special grade) |
| `grading_schemes` | `university_id`, `rounding` (`none` / `half_up_integer` / `half_up_one_decimal`) |
| `assessments` | `replaces_assessment_id` — makeup link; composite FK `(replaces_assessment_id, user_id)`, `on delete set null`, may not reference itself |

`supabase/tests/30_university_rls.test.sql` covers the new constraints and cross-user makeup links. The course catalog itself is static JSON (see [IUS integration](IUS_INTEGRATION.md)).

## Phase 3 tables

Migration `20261130090000_phase3_knowledge_workspace.sql`.

```mermaid
erDiagram
  COURSES |o--o{ DOCUMENTS : "optional"
  COURSES |o--o{ NOTES : "optional"
  DOCUMENTS |o--o{ NOTES : "notes about"
  NOTES ||--o{ NOTE_VERSIONS : history
  NOTES ||--o{ NOTE_LINKS : "links from"
  NOTES ||--o{ NOTE_LINKS : "links to"
  COURSES |o--o{ FORMULAS : "optional"
```

| Table | Purpose | Notes |
| --- | --- | --- |
| `documents` | Library items | `file_path` must start with the owner's id; `status` uploading → processing → ready / failed; `extracted_text` (≤ 400k chars) is produced in the browser for keyword search; course link set null on delete |
| `notes` | Rich-text notes | `content` is Tiptap/ProseMirror JSON (object), `content_text` its plain-text projection; optional course and document links (set null) |
| `note_versions` | Version history | snapshots on autosave (≥ 10 min apart), manual save and restore; cascade with the note |
| `note_links` | `[[Title]]` links | unique `(source, target)`, no self links; both ends cascade |
| `formulas` | Formula library | `latex`, `variables` jsonb array `{symbol, meaning, unit}` (≤ 40), example, tags, favourite |

**Storage:** private bucket `documents` (100 MB since Phase 7, PDF / images / text / Markdown / Word / PowerPoint / audio), owner-only policies on `<user id>/…` paths, read through 10-minute signed URLs. In local and demo workspaces files live in IndexedDB (`academia:local:v1:files`, `academia:demo:v1:files`).

`supabase/tests/40_phase3_rls.test.sql` covers isolation, cross-user links, storage paths, constraints and cascades.

## Phase 4 tables

Migration `20261201090000_phase4_ai.sql`.

| Table | Purpose | Notes |
| --- | --- | --- |
| `ai_conversations` | Tutor / Study Studio conversations | `mode` tutor · hint · studio; cascade with their course or document |
| `ai_messages` | Messages | `role` user · assistant only (no system rows); `citations` jsonb (≤ 40) with source id, title, page and excerpt |
| `ai_usage` | Usage log | feature, model, input/output tokens; kept when courses are deleted |
| `user_preferences.ai_enabled` | AI on/off | default true |

`supabase/tests/50_phase4_rls.test.sql` covers isolation, cross-user inserts, constraints and cascades.

## Phase 5 tables

Migration `20261202090000_phase5_learning.sql`.

| Table | Purpose | Notes |
| --- | --- | --- |
| `knowledge_nodes` | Concepts of a course | cascade with the course |
| `knowledge_edges` | Prerequisites (`from` is needed for `to`) | unique pair, no self edges; cycles are prevented in the app |
| `flashcard_decks` | Decks | `desired_retention` 0.70–0.99, `new_per_day`; course link set null |
| `flashcards` | Cards with FSRS state | `kind` basic · reverse · cloze (`cloze_index` required), `group_id` ties siblings, `state`, `due`, `stability`, `difficulty` (0–10), `reps`, `lapses`, `step`; concept link set null |
| `flashcard_reviews` | Review log | rating 1–4, state before, elapsed/scheduled days, resulting stability/difficulty |
| `practice_sets` | Practice sets / mock exams | `time_limit_minutes`, `shuffle`, `pass_percent` |
| `questions` | Questions | `kind`, `choices` jsonb, `answer` jsonb (value/tolerance/unit, accepted answers, truth, model answer, rubric), `points`; concept link set null |
| `test_attempts` | Attempts | `mode` practice · mock, deterministic `score_points`/`max_points`, `pending_points` for unassessed open answers |
| `question_attempts` | Per-question results | unique per attempt; `outcome` includes `self_assessed` and `ai_estimated`, which are labelled as estimates |
| `mistakes` | Mistake journal | category, topic or concept, correction, prevention, `resolved_at`; links set null |

Mastery is computed in the app from this evidence (`src/lib/domain/learning-insights.ts`), so no mastery table is stored. `supabase/tests/60_phase5_rls.test.sql` covers isolation, cross-user references, constraints and cascades.

## Phase 6 tables

Migration `20261203090000_phase6_productivity.sql`.

| Table | Purpose | Notes |
| --- | --- | --- |
| `study_sessions` | Planned study blocks | date, start/end (end after start), `status` planned · done · skipped, `source` manual · planner; course cascade, task/assessment set null |
| `focus_sessions` | Focus-timer sessions | `mode`, start/end, `focus_minutes` (0–1440), interruptions; links to course/task/study block set null so history survives deletions |
| `notifications` | In-app notifications | `kind`, internal `href` only (`/…`), unique `(user_id, dedupe_key)` so regeneration never duplicates, `read_at` |
| `user_preferences.planner_settings`, `.notification_settings` | Settings | jsonb objects |

`supabase/tests/70_phase6_rls.test.sql` covers isolation, cross-user links, constraints and set-null behaviour.

## Phase 7 — Extended ecosystem

Migration `20261204090000_phase7_ecosystem.sql`.

| Table | Purpose | Notes |
|---|---|---|
| `references` | Reference library | `citation_key` unique per user; authors as JSON `[{family, given}]`; optional course (set null) |
| `writing_projects` | Essays, reports, theses | Linked draft `note_id` and course (both set null); `citation_style` apa/mla/chicago/harvard/ieee |
| `lectures` | Lecture Companion | `audio_document_id` → documents (kind `recording`), `note_id`, `markers` JSON `[{t, label, kind}]`, optional transcript |
| `opportunities` | Scholarships, internships… | Status column, deadline, `requirements` checklist JSON, `applied_on` |
| `portfolio_profiles` | Public page settings | One per user; `slug` globally unique; `anon` may read rows with `is_public` |
| `portfolio_projects` | Portfolio items | `anon` may read an item only when it and its owner's profile are public |
| `expenses` | Income and expenses | `amount > 0`, ISO currency code, category |
| `budgets` | Monthly category limits | Unique per (user, category, currency) |
| `study_groups` | Shared groups | `invite_code`; readable by members only (`is_group_member()`) |
| `group_members` | Membership | Created only through `create_group()` / `join_group()` (security definer); owner can remove members, members can leave |
| `group_posts` | Group messages | Members read; authors insert/delete their own; the owner can delete any |

`supabase/tests/80_phase7_rls.test.sql` covers isolation, public portfolio visibility for `anon`, group membership rules and constraints.

## Phase 8 — Audit log

Migration `20261205090000_phase8_audit.sql`.

| Table | Purpose | Notes |
|---|---|---|
| `audit_logs` | Security events per user | `action` like `group.joined`; small `details` JSON (≤ 4 KB). Owner can read; nobody can insert, update or delete through the API. Rows are written by `write_audit()` (internal) from triggers on `portfolio_profiles`, `portfolio_projects`, `study_groups`, `group_members`, `user_preferences` (AI consent), and by `log_audit_event()` for an allow-list of app-reported events (labelled `reported_by: app`, max 30/min). Deleted with the account. |

`supabase/tests/90_phase8_audit.test.sql` covers isolation, append-only behaviour, the allow-list and trigger coverage.

## Calendar feed subscriptions (1.2)

Migration `20261206090000_calendar_subscriptions.sql`.

| Table | Purpose | Notes |
|---|---|---|
| `calendar_subscriptions` | Subscribed ICS/webcal feeds | `url` https only, unique per user (private feed URLs are owner-only under RLS); optional course; `last_synced_at`, `last_error`, `event_count` |
| `calendar_events.subscription_id` | Link from an event to its feed | Composite FK `(subscription_id, user_id)`, `on delete cascade`; a refresh replaces the feed's events |

`supabase/tests/95_calendar_subscriptions.test.sql` covers isolation, https-only, duplicates, cross-user references and the cascade.

## Roadmap tables

Added in the phase that needs them (see [ROADMAP](ROADMAP.md)):

- **Phase 2:** shipped (above). `course_topics` moves to Phase 4 with syllabus import.
- **Phase 3:** shipped (above).
- **Phase 4:** shipped (above). Embedding tables (`document_chunks`, `document_embeddings`) are deferred until an embedding provider is chosen.
- **Phase 5:** shipped (above); `mastery_records` replaced by computed estimates.
- **Phase 6:** shipped (above); plans are proposals in the app, so no `study_plans` table.
- **Phase 7:** shipped (above). Applications are fields on `opportunities`; no `integrations` table because tokens are never stored.
- **Phase 8:** shipped (above).
