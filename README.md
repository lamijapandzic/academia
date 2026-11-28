# Academia

**Your academic life, intelligently organized.**

Academia is a student operating system — one calm workspace for semesters, courses, timetables and (in later phases) grades, notes, flashcards, practice and source-grounded AI help. It is built around a single feedback loop: *organize → understand → learn → improve*.

> **Status: Phase 1 — Foundation.** Accounts, onboarding, the application shell, a customisable dashboard, and semester and course management are implemented and persisted. Everything else on the roadmap appears in the app clearly labelled *Coming soon*; nothing pretends to work. See [ROADMAP](docs/ROADMAP.md).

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
| `npm run typecheck` | TypeScript (strict) |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Unit tests (Vitest) — domain logic, repositories, validation, navigation |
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
- [Roadmap](docs/ROADMAP.md)
- [Changelog](CHANGELOG.md)
- [CLAUDE.md](CLAUDE.md) — conventions for AI coding agents working in this repo

## Deployment (Vercel)

1. Import the repository in Vercel; the framework preset is detected automatically.
2. Add the environment variables from `.env.example` (mark `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret).
3. Set `NEXT_PUBLIC_SITE_URL` to the production URL and add `<url>/auth/callback` to Supabase's redirect allow-list.
4. Apply migrations to the production database before the first deploy.

## Known limitations

- **AI features are not implemented yet** (Phase 4). No data is sent to any AI provider.
- **Interface localisation** (Bosnian, Turkish) is not implemented; the preference is stored and the UI is English-only.
- **Local mode is per-browser.** It is not synced, and local data is not migrated when you create an account (export it first).
- **PWA:** a web app manifest and icons are provided so the app is installable; there is no offline service worker yet.
- **Grade, calendar, task and attendance modules** arrive in Phase 2. Their navigation entries and course tabs are labelled *Coming soon*.
- RLS is tested against PostgreSQL with a minimal Supabase shim (`supabase/tests/00_supabase_shim.sql`), not against a live Supabase stack.
