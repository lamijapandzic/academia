# CLAUDE.md

Guidance for AI coding agents working on Academia. Read this, then `docs/ARCHITECTURE.md`, before changing code.

@AGENTS.md

## Commands

- `npm run check` — typecheck, lint and unit tests. Run before finishing any change.
- `npm run build` then `npm run test:e2e` — end-to-end + accessibility tests against a production build. In sandboxes with a preinstalled browser set `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- `npm run test:db` — migrations + RLS tests against a throwaway PostgreSQL database (`PGHOST`, `PGPORT`, `PGUSER`).

## Next.js 16 specifics (this is not the Next.js in most training data)

- `src/proxy.ts` replaces `middleware.ts`. It only refreshes sessions and redirects; it is **not** an authorisation layer.
- `cacheComponents` is on. Reading `cookies()`/`headers()`/`searchParams` in a Server Component must sit behind `<Suspense>`. Client components using `useSearchParams()` must be wrapped in `<Suspense>` by their page.
- Route segment configs like `dynamicParams` are incompatible with `cacheComponents`. Prefer static routes.
- `next lint` is gone; use `npm run lint` (ESLint flat config).
- Bundled docs live in `node_modules/next/dist/docs/`.

## Architecture rules

- **New tables:** add the table to `ENTITY_SCHEMAS` (and `ENTITY_RULES` for cross-field checks), `EntityTypes`, `relations.ts` (FK behaviour) and `UNIQUE_KEYS`; `entities.test.ts` fails if the relation map and the SQL disagree. Use `useEntities` / `useEntityMutations` in the UI.
- **UI never talks to Supabase directly.** Go through the `Repository` interface (`src/lib/data/repository.ts`) via hooks in `src/lib/data/hooks.ts`. Both `SupabaseRepository` and `LocalRepository` must implement every method.
- **Validate at the boundary.** Every write goes through a Zod schema in `src/lib/domain/schemas.ts`; repositories re-validate. The database adds `check` constraints and RLS as the last line of defence.
- **Domain logic is pure and tested.** Date, timetable, semester and (later) grade calculations live in `src/lib/domain/` with Vitest tests. Never compute grades or schedules with AI.
- **Wall-clock time.** Use `wallClock(now, profile.timezone)` and ISO date strings; never rely on the server's or browser's time zone for academic dates.
- **Database changes** are new files in `supabase/migrations/` (never edit an applied migration). Every new table needs `user_id uuid not null default auth.uid()`, RLS enabled, owner-only policies with `with check`, composite foreign keys `(parent_id, user_id)` to prevent cross-user references, an `updated_at` trigger, and tests in `supabase/tests/`.
- **Honesty in the UI.** Every visible control performs a real action or is labelled unavailable. Unbuilt modules use `PlannedModule`. Sample data appears only in the clearly labelled demo workspace.
- **Never `<Link>` to `/local`.** Prefetching would switch workspaces; use a plain `<a>`.

## Conventions

- TypeScript strict; no `any`. Domain types mirror database columns (snake_case).
- Styling: Tailwind v4 with tokens from `src/app/globals.css` (`bg-surface`, `text-muted-foreground`, `border-border`, `bg-primary`…). Don't use raw hex colours in components except course colours from `src/lib/course-colors.ts`.
- Text sizes are explicit (`text-[13px]`); use `tabular` for numbers and `font-mono` for codes, times and statistics.
- Icons: `lucide-react`. Animations: 150–300 ms, respect `prefers-reduced-motion`.
- Accessibility: label every icon-only button, keep visible text inside accessible names, maintain 4.5:1 contrast. The axe tests in `e2e/a11y.spec.ts` must stay green.
- Keep `docs/` and `CHANGELOG.md` in sync with behaviour changes.
