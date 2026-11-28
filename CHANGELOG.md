# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.2.0] — 2026-11-28 — Phase 2: Academic management

### Added
- **Grade Intelligence** (`src/lib/domain/grades.ts`): deterministic engine for weighted and points-based grading with drop-lowest, bonus, excused work, minimum-score rules, required-score solving, GPA and impact ranking. Scale presets: percentage, US 4.0, Bosnia and Herzegovina 10-point, Turkish 4.0, ECTS. 31 tests including the specification's worked example (79.375% needed on the final).
- Course **Grades** tab with inline score entry (`17`, `17/20` or `85%`), grading settings, categories and assessments; **What-if Simulator** with projection chart, grade-band table, solve-for and saved scenarios; **/grades** overview with semester and cumulative GPA, forecast and semester comparison.
- **Tasks** (`/tasks` and each course's Assignments tab): quick capture, inbox, views, grouping, Kanban board, subtasks, step templates, dependencies, recurrence, submissions.
- **Calendar** (`/calendar`): five views, recurrence, drag to reschedule, conflicts, filters, ICS import and export.
- **Attendance** (`/attendance` and course tab) with per-course policies; **Goals** (`/goals`) measured from real data.
- Dashboard widgets: Deadlines, Upcoming exams, Grades. Today's focus now includes exams, deadlines and attendance.
- Command palette: new task/event, add grades per course, upcoming exams, task search. Quick create: task, event, goal.
- Migration `20261128120000_phase2_academic_management.sql`: 11 tables with RLS and composite ownership keys; RLS tests in `supabase/tests/20_phase2_rls.test.sql`.
- Generic entity layer (`list/create/createMany/update/remove`) in both repositories, with a relation map that a unit test checks against every foreign key in the migrations.
- Demo workspace extended with grades, tasks, events, attendance and goals.

### Changed
- Semantic colours (success, warning, danger, info) darkened in light mode so badge text meets 4.5:1 on its tint.
- Module availability is driven by `SHIPPED_PHASE` in `src/lib/navigation.ts`.

### Fixed
- Percentages that are exactly halfway (e.g. 63.75%) could round down because of floating-point error; display rounding now strips binary noise first.

## [0.1.0] — 2026-11-28 — Phase 1: Foundation

### Added
- Next.js 16 project (App Router, Cache Components, Turbopack), strict TypeScript, Tailwind v4 design tokens, light/dark themes, six accent colours, compact/comfortable density.
- Brand: arch-and-bar symbol, Instrument Serif wordmark, app icons and web app manifest.
- Landing page and privacy summary.
- Supabase migration: `profiles`, `user_preferences`, `academic_years`, `semesters`, `courses`, `instructors`, `course_schedules`, private `avatars` bucket; RLS, composite ownership foreign keys, constraints, triggers.
- Authentication: email/password, Google OAuth, email verification, password reset, session refresh via `proxy.ts`, sign-out, account deletion (`DELETE /api/account`), JSON export.
- Repository layer with Supabase and browser-local implementations; clearly labelled demo workspace.
- Five-step onboarding with dashboard personalisation.
- Application shell: customisable sidebar (reorder/hide/pin), semester and workspace switchers, quick create, command palette, keyboard shortcuts, notification panel, theme switcher, mobile bottom navigation and drawer, tablet rail.
- Dashboard widgets: today's focus, getting started, today's timetable, next class, semester progress, courses (with pinning), weekly class load, credit load; drag-and-drop customisation.
- Semester and academic-year management, archive.
- Course workspace: overview (objectives, textbooks, prerequisites), weekly schedule with overlap detection, instructors.
- Settings: profile and avatar, academic/region, study preferences, appearance, navigation, data & privacy, account.
- Tests: Vitest unit tests, PostgreSQL RLS tests, Playwright smoke tests and axe accessibility tests (desktop + mobile).

### Fixed (during development)
- Prefetched "Explore the demo" links switched the browser into the demo workspace; `/local` links are now plain anchors and the route ignores prefetches (regression test added).
- Secondary text colours raised to meet WCAG AA contrast on all surfaces.
