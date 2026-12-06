# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.2.1] — 2026-12-07

### Added
- **Fill in from syllabus** on IUS courses created before one-click setup: adds the chosen sections' timetable, teaching staff, Knowledge Map topics and formulas, skipping anything already there.

### Fixed
- Browsers could keep an old catalog snapshot (fetched with `force-cache`); catalog files are now requested with a version string.
- Bosnian dates in browsers without Bosnian locale data (Chromium) fall back to Serbian Latin month names instead of "M12".

## [1.2.0] — 2026-12-07 — Restore, calendar subscriptions, more translations

### Added
- **Restore from an export** (Settings → Data & privacy, and on the onboarding screen): adds every record of an Academia export to the current workspace with new ids and intact links — for backups and for moving a browser-only workspace into an account. Files and AI history aren't part of an export.
- **Calendar feed subscriptions** (Integrations → Calendar feeds): subscribe to an ICS/webcal URL (Google, Outlook, university calendars); events refresh every 6 hours while the calendar is open or on demand. Migration `20261206090000_calendar_subscriptions.sql` with RLS tests. Repositories gain `removeMany`.
- **Syllabus link import** now also fills sections, teaching staff, office hours and the textbook.
- Bosnian and Turkish for the dashboard, course tabs, calendar views and the IUS course setup sheet; dates follow the interface language.

## [1.1.0] — 2026-12-06 — IUS one-click course setup

### Added
- Adding an IUS course from the catalog now sets everything up: pick your lecture/tutorial/lab section and Academia creates the timetable, lecturer and assistants (with e-mail and office hours), grading plan with every assessment, weekly topics on the Knowledge Map, a standard formula sheet for the subject and the textbook.
- Catalog snapshot now includes section timetables, teaching staff (name, title, institutional e-mail), office hours and required textbooks, parsed from the already retrieved public syllabus pages (no new crawl).
- Formula packs for 14 subject areas, each formula checked with KaTeX in tests.

### Changed
- The import screen is shorter: sections first, everything else added automatically with opt-outs; the grading plan editor opens on demand.
- Privacy policy for the catalog: institutional staff e-mails and office hours are now stored as published; phone numbers and photos are not.

## [1.0.0] — 2026-12-05 — Phase 8: Production readiness

### Added
- **Content Security Policy** and hardened headers (`src/lib/security/headers.ts`), COOP, stricter Permissions-Policy.
- **Shared rate limiter** with bounded memory and cross-site request rejection on every API route (account deletion is now rate-limited too).
- **Audit log** (`audit_logs`, migration `20261205090000_phase8_audit.sql`): append-only, trigger-written events for public portfolio, groups and AI consent, plus allow-listed sign-in, password, export and import events; **Settings → Account → Security activity**. RLS tests.
- **Interface languages**: Bosnian and Turkish for navigation, menus, command palette, page titles and settings; `<html lang>` follows the choice.
- **Offline support**: service worker (`public/sw.js`), offline page, offline notice for account workspaces; cached pages cleared on sign-out.
- **Performance budgets** (`npm run budget`) and a **CI workflow** (check, build, budget, e2e + axe, database tests).
- Docs: `DEPLOYMENT.md`, `SECURITY.md`, `PERFORMANCE.md`, `I18N.md`. E2E `e2e/phase8.spec.ts`; more pages in the axe suite.

### Changed
- KaTeX loads on first use (about 70 KB gzipped less JavaScript on every page).

### Fixed
- Lecture recording was blocked by `Permissions-Policy: microphone=()`; the microphone is now allowed for this origin.
- Account deletion left documents and lecture recordings in storage; they are now removed with the account.

## [0.8.0] — 2026-12-04 — Phase 7: Extended ecosystem

### Added
- **Writing** (`/writing`): writing projects with a linked draft note, word target and daily pace, sentence and readability statistics, `[@key]` citation check, bibliography insertion, optional AI feedback (advice only).
- **Reference manager**: APA 7, MLA 9, Chicago author-date, Harvard and IEEE formatting; BibTeX import and export.
- **Lecture Companion** (`/lectures`, course tab): browser recording with time-stamped markers, optional labelled live transcript, recording stored in the private library, generated lecture note, seek-to-marker playback, optional AI summary. Library plays audio files.
- **Opportunities** (`/opportunities`): status board with deadlines and requirement checklists.
- **Portfolio** (`/portfolio`) with per-item visibility and an opt-in public page `/p/<slug>` (accounts only).
- **Student finance** (`/finance`): income and expenses per currency, monthly summaries, category budgets, CSV export.
- **Study groups** (`/groups`, accounts only): create, join with an invite code, members and posts.
- **Integrations** (`/integrations`): Canvas and Moodle assignment import to tasks, calendar feed URL import; hardened server fetch (`safeGet`) against SSRF; tokens never stored. Google/Microsoft shown as not configured.
- Pure, tested domain modules `citations.ts`, `ecosystem.ts`, `integrations/address.ts`.
- Migration `20261204090000_phase7_ecosystem.sql` (11 tables, group functions, public portfolio policies, audio in the documents bucket, 100 MB limit) with RLS tests. Demo workspace data for every new module. E2E `e2e/phase7.spec.ts`; new pages in the axe suite.

### Changed
- All roadmap modules through Phase 7 are available; the sidebar "Study groups" and "Create" menu entries now work.

## [0.7.0] — 2026-12-03 — Phase 6: Productivity and intelligence

### Added
- **Study Planner** (`/planner`): deterministic constraint scheduler with settings (window, daily max, block/break length, rest days, exam prep), proposal review before saving, optional AI review, manual blocks; study blocks appear in the calendar.
- **Focus Room** (`/focus`): pomodoro, deep work and stopwatch with pause/interruptions; focus time saved automatically and linked to planned blocks.
- **Exam Center** (`/exams`): countdowns, explained readiness estimates with advice, revision plans.
- **Analytics** (`/analytics`, Recharts): study time, course results, flashcard reviews, practice scores, key figures; table view for every chart.
- **Notifications**: real notification center (deadlines, exams, due reviews, attendance, today's plan) with read state and optional browser notifications; settings in Data & privacy.
- **Daily briefing** dashboard widget, optionally written by AI from computed facts (`/api/ai/advice`).
- Pure, tested domain modules: `planner.ts`, `productivity.ts`, `briefing.ts`; cross-module `useStudyContext`.
- Migration `20261203090000_phase6_productivity.sql` with RLS tests. E2E `e2e/phase6.spec.ts`; new pages in the axe suite.

## [0.6.0] — 2026-12-02 — Phase 5: Intelligent learning

### Added
- **Flashcards** (`/flashcards`, course tab): decks, FSRS-5 spaced repetition, keyboard review (Space, 1–4) with interval previews and undo, cloze and reverse cards, Anki/CSV import and export, AI card generation from notes.
- **Practice Center** (`/practice`, course tab): six question types with deterministic grading and partial credit, practice mode with instant feedback, timed mock exams (seeded shuffle, auto-submit), results by concept, self-assessment and labelled AI estimates for open answers, AI question generation (answer keys validated).
- **Mistake Journal** (`/mistakes`, course tab): categories, concepts/topics, fixes and prevention notes, logging from practice results, recurring-pattern detection.
- **Knowledge Map** (`/knowledge-map`, course tab): concepts and prerequisites with cycle prevention, layered map, evidence-based mastery with explanations, "ready to learn next".
- Pure, tested domain modules: `fsrs.ts`, `flashcards.ts`, `practice.ts`, `learning-insights.ts`; AI routes `/api/ai/generate` and `/api/ai/estimate`.
- Migration `20261202090000_phase5_learning.sql` (10 tables) with RLS tests; local repository now mirrors SQL column defaults (`now()`, `current_date`).
- Demo workspace: concept map, deck with reviewed cards, practice set, mistakes. E2E `e2e/phase5.spec.ts`; new pages in the axe suite.

## [0.5.0] — 2026-12-01 — Phase 4: AI integration

### Added
- **AI service layer** (`src/lib/ai/`, `/api/ai/status|chat|extract`): server-only Anthropic SDK client using Claude Opus 5.5 with server-side refusal fallbacks, streamed answers (SSE), structured outputs re-validated with Zod, sign-in requirement on hosted deployments, per-user rate limits, safe error messages.
- **Course AI Tutor** (course tab) with **Hint Mode**, saved conversations and verified `[n]` citations to notes and documents.
- **Study Studio** (`/study-studio`): document viewer beside a grounded assistant; citations jump to the PDF page.
- **AI syllabus import** and **AI timetable import** (My Courses → Import with AI): editable review with weight, duplicate and overlap checks and explicit confirmation; nothing is saved before you confirm.
- Retrieval (`src/lib/domain/retrieval.ts`): page-aware chunking, BM25 ranking, context budgeting and citation verification — all pure and tested.
- Safe answer renderer (Markdown subset + KaTeX, no HTML injection).
- Settings → Data & privacy: AI on/off switch, what is sent, and this month's AI usage.
- Migration `20261201090000_phase4_ai.sql` (conversations, messages, usage, `ai_enabled`) with RLS tests; e2e `e2e/phase4.spec.ts` (AI routes stubbed — the test server has no key).

### Fixed
- Finished classes in "Today's timetable" were faded with opacity, failing contrast late in the day; they now use muted colour and a strike-through.

## [0.4.0] — 2026-11-30 — Phase 3: Knowledge workspace

### Added
- **Notes** (`/notes`, course Notes tab): Tiptap editor with toolbar and slash commands, seven templates (lecture, Cornell, problem set, lab report, reading summary, exam review, blank), KaTeX equations, tables, to-do lists, `[[links]]` with backlinks and create-missing, debounced autosave with status, version history (line diff, restore, 50 automatic snapshots kept), Markdown export, print, tags, pin and archive.
- **Library** (`/library`, course Materials tab): drag-and-drop uploads, browser-side text extraction, search inside documents with highlighted snippets, document details, notes attached to documents, delete with file cleanup.
- **Document viewer** (`/library/[id]`): PDF.js canvas viewer with lazy pages, zoom and page navigation; image and text viewers; download.
- **Formula library** (`/formulas`, course Formulas tab): live KaTeX preview with brace checks, variable tables pre-filled from the LaTeX, units, examples, tags, favourites, copy LaTeX.
- **Global search** in the command palette across notes, documents and formulas; new actions: new note, upload document, new formula.
- Pure, tested domain modules: `notes.ts` (plain text, links, Markdown, versions, diff, templates), `search.ts`, `formulas.ts`, `documents.ts`.
- Migration `20261130090000_phase3_knowledge_workspace.sql` (5 tables, private `documents` bucket) with RLS tests; `Repository` gains document file methods; local workspaces store files in IndexedDB.
- Demo workspace: two linked notes and a formula sheet.
- E2E `e2e/phase3.spec.ts`; notes, editor, library, formulas and course notes pages in the axe suite.

### Changed
- `SHIPPED_PHASE` is 3; Library added to the sidebar.

## [0.3.0] — 2026-11-29 — University rules: IUS

### Added
- **University rules adapters** (`src/lib/universities/`): `UniversityRules` interface, registry and shared academic-record maths (ECTS-weighted GPA/CGPA, latest-attempt repeats, special grades, registered/GPA/earned credits, standing, honour lists with "not yet confirmed" state). IUS adapter from the Study Rules (May 2024) with tests for every band boundary and rule.
- **IUS course catalog**: static snapshot of public E-Campus syllabi and first-cycle curricula (`public/data/ius/`), with per-version status (current, historical, incomplete, not retrieved). Polite crawler `scripts/ius/fetch_catalog.py` (robots crawl-delay, no lecturer contact data).
- **Course catalog page** (`/courses/catalog`): program recommendations by semester, search across all courses, syllabus-link import (`/api/catalog/ius/syllabus`, E-Campus URLs only); review sheet with version choice, editable components and confirmation for historical or incomplete syllabi.
- University, enrollment year, program and track in onboarding and Settings → Academic.
- **Academic Progress** page (`/progress`): GPA/CGPA, standing, honours, graduation progress, course comparison, GPA forecast, semester history and sources.
- Course Grades tab: IUS record panel (enrollment status, official transcript grade, B&H equivalent, grade provenance), rounding rule per scheme, makeup assessments, projected semester GPA/CGPA and honours in the simulator.
- Dashboard widget **Academic standing**; IUS scale preset.
- Migration `20261129090000_university_integration.sql` and RLS tests.
- Unconfirmed rules (N/A = 0.0 grade points, no rounding, only F blocks honours, unrounded honour GPAs) are listed in `UniversityRules.assumptions` and labelled "Assumption — not confirmed by IUS" wherever they affect results.
- E2E flow `e2e/ius.spec.ts`; Academic Progress and catalog pages added to the axe suite.

### Fixed
- Select fields inside a `Field` had no accessible name (the label's `id` landed on Radix's root instead of the trigger). `Select` now forwards `id`/`aria-*` to its trigger, including inside react-hook-form `Controller`s.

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
