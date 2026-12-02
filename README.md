# Academia

**Your academic life, intelligently organized.**

Academia is a student operating system — one calm workspace for semesters, courses, timetables and (in later phases) grades, notes, flashcards, practice and source-grounded AI help. It is built around a single feedback loop: *organize → understand → learn → improve*.

> **Status: 1.0 — all roadmap phases (1–8) shipped.** On top of the Phase 1 foundation (accounts, onboarding, shell, dashboard, semesters and courses), grades with a what-if simulator, calendar, tasks, attendance, goals, optional IUS rules, notes, a document library, a formula library, flashcards with spaced repetition, a practice center with mock exams, a mistake journal, a knowledge map, a study planner, a focus timer, an exam center, analytics, notifications, a writing assistant with a reference manager, a lecture companion, opportunities, a portfolio with an opt-in public page, student finance, study groups, Canvas/Moodle/calendar-feed import and optional AI features (tutor, Study Studio, syllabus and timetable import — enabled when the server has an Anthropic API key) are implemented and persisted. Security hardening, an audit log, English/Bosnian/Turkish navigation, offline support and performance budgets are in place. Anything not built is labelled as unavailable — nothing pretends to work. See [ROADMAP](docs/ROADMAP.md).

## What works today

| Area | Included |
| --- | --- |
| Landing page | Product positioning, code-rendered interface preview, workflow, privacy, FAQ. No invented testimonials or statistics. |
| Authentication | Email + password, Google OAuth, email verification, password reset, session refresh, sign-out, account deletion, JSON data export. |
| Onboarding | Five optional steps: profile (incl. picture), region and grading system, study preferences, first semester, first courses. Personalises the initial dashboard. |
| Shell | Collapsible, customisable sidebar (reorder / hide / pin), semester switcher, quick create, command palette (⌘K / Ctrl K), keyboard shortcuts, notification centre, theme switcher, mobile bottom navigation and drawer, tablet icon rail. |
| Dashboard | Today's focus (built deterministically from your data), today's timetable, next class with countdown and location, semester progress, courses with pinning, weekly class load, credit load, getting-started checklist. Drag to reorder, hide, resize, compact/comfortable density. |
| Semesters | Academic years, semesters with inclusive dates and teaching-week calculation, current-semester selection, archive/restore, delete with cascade. |
| Courses | Per-course workspace: overview (description, objectives, textbooks, prerequisites), weekly schedule with overlap detection, instructors with office hours. Archive, pin, edit, delete. |
| Grades | Weighted or points-based schemes, scale presets, drop-lowest, bonus, excused work, minimum-score rules, pass/fail. Banked points vs. current average, possible range, required average for any target, solve-for one assessment, impact ranking, semester and cumulative GPA, GPA forecast. All arithmetic is deterministic and tested. |
| What-if simulator | Sliders for upcoming work, best/worst cases, projection chart, required average per grade, saved scenarios. Never changes recorded grades. |
| Calendar | Day, week, month, agenda and semester views combining classes, exams, deadlines, tasks and your events; recurrence; drag to reschedule; conflict detection; ICS import (with review) and export. |
| Tasks | Quick capture (`Read ch. 4 !high #exam tomorrow`), inbox, today/upcoming/overdue, list or Kanban, subtasks and step templates, dependencies, recurrence, submission tracking. |
| Attendance | Per-course policies, quick marking, rates, absences remaining and warnings. |
| Goals | GPA, course-grade, credit and task goals measured from your data; milestones; manual tracking. |
| University rules (IUS) | Optional IUS mode: official grade scale with B&H equivalents, ECTS-weighted GPA/CGPA, repeats, special grades, standing, Dean's/Rector's list indicators, course catalog from public E-Campus syllabi with program recommendations and syllabus-link import, Academic Progress page and dashboard widget. Independent tool — not affiliated with IUS. See [IUS integration](docs/IUS_INTEGRATION.md). |
| Notes | Rich-text editor with slash commands, templates, KaTeX equations, tables, to-dos, `[[links]]` and backlinks, autosave, version history with diff/restore, Markdown export. |
| Library | Upload PDFs, images, text, Word and PowerPoint (private storage); PDF viewer; search inside documents (text extracted in your browser). |
| Formula library | LaTeX formulas with live preview, variables and units, worked examples, favourites. |
| Global search | ⌘K searches notes, documents and formulas with highlighted snippets. |
| Flashcards | FSRS-5 spaced repetition, cloze and reverse cards, keyboard review, Anki/CSV import-export. |
| Practice Center | Six question types graded deterministically (with partial credit), practice mode and timed mock exams, results by concept; open answers self-assessed or AI-estimated (labelled). |
| Mistake Journal | Log mistakes with fixes and prevention notes; recurring patterns highlighted. |
| Knowledge Map | Concepts and prerequisites per course with evidence-based mastery estimates and "ready to learn next". |
| Study Planner | Proposes study blocks around classes and events before each deadline, within your limits; you approve before anything is added. |
| Focus Room | Pomodoro, deep work and stopwatch; focus time is recorded automatically. |
| Exam Center | Countdowns, explained readiness estimates and revision plans. |
| Analytics | Study time, results, reviews and practice trends with table views. |
| Notifications | Deadlines, exams, due reviews, attendance and today's plan; optional browser notifications. |
| AI (optional) | Course tutor with Hint Mode and verified citations, Study Studio, AI syllabus and timetable import with review. Needs `ANTHROPIC_API_KEY` on the server; otherwise clearly marked as not set up. Can be switched off per student. |
| Settings | Profile, time zone, grading system, language preferences, study preferences, theme, accent colour, density, navigation, export, password change, account deletion. |
| Modes | **Cloud** (Supabase, RLS-protected) · **Local** (browser-only workspace) · **Demo** (clearly labelled sample data in the browser). |

## Quick start

Requirements: Node.js 20.9+ and npm.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Without Supabase credentials the app runs in **local mode**: choose *Explore the demo* or *Start a local workspace* on the sign-in page. Data then lives only in that browser's `localStorage`.

### Connecting Supabase (accounts and cloud persistence)

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the migration in `supabase/migrations/` — either with the Supabase CLI (`supabase link --project-ref <ref>` then `supabase db push`) or by pasting the SQL file into the SQL editor.
3. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and (for account deletion) `SUPABASE_SERVICE_ROLE_KEY`.
4. In **Authentication → URL Configuration**, set the Site URL (e.g. `http://localhost:3000`) and add `http://localhost:3000/auth/callback` (and your production equivalent) to the redirect allow-list.
5. Optional — Google sign-in: create an OAuth client in Google Cloud Console with the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`, then enable the Google provider in **Authentication → Providers** with its client ID and secret.
6. Restart `npm run dev`.

Email confirmation is on by default in Supabase; new users are sent to `/verify-email` and land in onboarding after clicking the link.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run budget` | Per-page JavaScript budgets (after a build) |
| `npm run typecheck` | TypeScript (strict) |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Unit tests (Vitest) — grade engine, calendar/ICS, tasks, attendance, goals, repositories, validation |
| `npm run test:e2e` | Playwright end-to-end and axe accessibility tests against a production build (run `npm run build` first) |
| `npm run test:db` | Applies migrations to a disposable PostgreSQL database and runs the Row Level Security tests (needs `psql`/`createdb` and `PG*` env vars) |
| `npm run check` | Typecheck + lint + unit tests |

## Project structure

```
src/
  app/                 Routes (App Router)
    (marketing)/       Landing and privacy pages (static)
    (auth)/            Sign in, sign up, password reset, email verification
    (workspace)/       Authenticated workspace: onboarding + (shell) pages
    auth/              OAuth / email-link callbacks (route handlers)
    api/account/       Account deletion (route handler, service role)
    local/             Switches the browser into local or demo mode
  components/          UI primitives (ui/), shell, dashboard, courses, settings…
  lib/
    domain/            Types, Zod schemas, pure academic/time logic (+ tests)
    data/              Repository interface, Supabase + local implementations, React Query hooks
    supabase/          Browser, server and proxy clients
  proxy.ts             Session refresh + optimistic route protection
supabase/
  migrations/          SQL migrations (schema, RLS, triggers, storage policies)
  tests/               Supabase shim + RLS authorisation tests
e2e/                   Playwright smoke and accessibility tests
docs/                  Product, architecture, design, database and roadmap docs
```

## Documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md) — layers, data modes, auth flow, security, decisions
- [Design system](docs/DESIGN_SYSTEM.md)
- [Database schema](docs/DATABASE_SCHEMA.md) — tables, RLS, ER diagram
- [IUS integration](docs/IUS_INTEGRATION.md) — sources, rules, catalog, assumptions, open questions
- [Roadmap](docs/ROADMAP.md)
- [Deployment](docs/DEPLOYMENT.md) — production checklist, environment, updates
- [Security](docs/SECURITY.md) — controls, trade-offs, review checklist
- [Performance](docs/PERFORMANCE.md) — budgets and techniques
- [Interface languages](docs/I18N.md) — coverage and how to translate
- [Changelog](CHANGELOG.md)
- [CLAUDE.md](CLAUDE.md) — conventions for AI coding agents working in this repo

## Deployment (Vercel)

1. Import the repository in Vercel; the framework preset is detected automatically.
2. Add the environment variables from `.env.example` (mark `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret).
3. Set `NEXT_PUBLIC_SITE_URL` to the production URL and add `<url>/auth/callback` to Supabase's redirect allow-list.
4. Apply migrations to the production database before the first deploy.

## Known limitations

- **AI features need an Anthropic API key** on the server (`ANTHROPIC_API_KEY`). Without one they are labelled as not set up and nothing is sent. Search for the tutor is keyword-based (BM25); embedding search is not implemented.
- **Interface localisation:** Bosnian and Turkish cover navigation, menus, the command palette, page titles and settings; module screens are still in English (see [I18N](docs/I18N.md)).
- **Local mode is per-browser.** It is not synced, and local data is not migrated when you create an account (export it first).
- **Offline:** the app is installable and works offline for browser-only workspaces and previously visited pages; account workspaces need a connection to load and save data.
- **Calendar sync** with Google/Outlook and Drive/OneDrive is not implemented: it needs OAuth apps registered by whoever runs the server, so the Integrations page shows them as "Not configured". Use ICS export/import, or subscribe to a calendar's ICS/webcal feed under Integrations (refreshed automatically). Canvas and Moodle import uses a personal token that is used once and never stored. Reminders are in-app (and optional browser notifications while open); there are no email or push digests.
- **Timetable import** from PDFs or screenshots needs the AI layer (Phase 4); ICS import works now.
- Each course has one weekly timetable; per-week timetable versions are not supported yet.
- RLS is tested against PostgreSQL with a minimal Supabase shim (`supabase/tests/00_supabase_shim.sql`), not against a live Supabase stack.
