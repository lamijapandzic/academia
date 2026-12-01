# Architecture

## Stack

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js 16 (App Router, Turbopack, Cache Components) | `src/proxy.ts` instead of middleware |
| Language | TypeScript (strict) | |
| Styling | Tailwind CSS v4 + hand-written shadcn-style primitives on Radix (`radix-ui`) | Tokens in `globals.css` |
| Data | Supabase (PostgreSQL, Auth, Storage) | RLS on every table |
| Client state | TanStack Query | Caching, invalidation, optimistic preference updates |
| Forms | React Hook Form + Zod 4 | Same schemas validate forms and repository writes |
| Motion | `motion` | 150–300 ms, reduced-motion aware |
| Drag and drop | `@dnd-kit` | Dashboard widgets (pointer + keyboard) |
| Command palette | `cmdk` | |
| Tests | Vitest, Playwright, axe-core, PostgreSQL RLS tests | |

Libraries named in the product spec for later phases (Recharts, React Flow, FullCalendar, Tiptap, KaTeX, pgvector, Anthropic SDK) are deliberately **not installed yet** — each is added in the phase that uses it.

## Layers

```mermaid
flowchart TB
  subgraph Browser
    UI["Pages & components<br/>(app/, components/)"]
    Hooks["Data hooks<br/>TanStack Query (lib/data/hooks.ts)"]
    Repo{{"Repository interface<br/>(lib/data/repository.ts)"}}
    Local["LocalRepository<br/>localStorage"]
    SupaRepo["SupabaseRepository<br/>supabase-js (user JWT)"]
    Domain["Domain logic & Zod schemas<br/>(lib/domain/) — pure, tested"]
  end
  subgraph Server["Next.js server"]
    Proxy["proxy.ts<br/>session refresh + redirects"]
    Routes["Route handlers<br/>/auth/callback · /auth/confirm · /api/account · /local"]
  end
  subgraph Supabase
    Auth["Auth"]
    DB[("PostgreSQL<br/>RLS + constraints + triggers")]
    Storage[("Storage<br/>private avatars bucket")]
  end
  UI --> Hooks --> Repo
  UI --> Domain
  Repo --> Local
  Repo --> SupaRepo
  Local --> Domain
  SupaRepo --> Domain
  SupaRepo --> DB
  SupaRepo --> Storage
  SupaRepo --> Auth
  Proxy --> Auth
  Routes --> Auth
  Routes -- "service role (deletion only)" --> DB
```

## Data modes

The workspace runs on one of three backends, chosen in `resolveRepository()`:

| Mode | Selected when | Persistence | Purpose |
| --- | --- | --- | --- |
| Cloud | Supabase env vars set and the user is signed in | PostgreSQL via RLS | Real accounts |
| Local | `academia_local=empty` cookie | `localStorage["academia:local:v1"]` | Use without an account / without Supabase |
| Demo | `academia_local=demo` cookie | `localStorage["academia:demo:v1"]` | Clearly labelled sample workspace |

The cookie only picks the storage backend; it grants no server-side access. Demo and local use separate keys so opening the demo can never overwrite a real local workspace. Links to `/local` are plain anchors and the route ignores prefetch requests, because a prefetched link would otherwise switch workspaces without a click (a bug found and covered by an e2e test).

## Authentication flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant A as Supabase Auth
  participant C as /auth/callback
  B->>A: signUp / signInWithPassword / signInWithOAuth (PKCE)
  A-->>B: email link or OAuth redirect → /auth/callback?code=…
  B->>C: GET /auth/callback?code&next
  C->>A: exchangeCodeForSession(code)
  C-->>B: Set session cookies, clear local-mode cookie, redirect to safe `next`
  B->>P: any workspace route
  P->>A: getClaims() (refreshes cookie)
  P-->>B: continue, or redirect to /login?next=…
```

- `next` parameters are restricted to same-origin relative paths (`safeNext`, unit-tested).
- Password reset uses the same callback with `next=/reset-password`.
- `/auth/confirm` supports token-hash links for custom email templates.
- Account deletion (`DELETE /api/account`) verifies the session server-side, requires a confirmation header and same origin, removes the user's storage objects, then deletes the auth user; all rows cascade.

## Rendering

- Marketing and auth pages are static (prerendered).
- The workspace is client-rendered behind `DataProvider`: it is entirely user-specific, all reads are authorised by RLS, and the UI benefits from instant optimistic interactions. Server Components are used where content is not user-specific.
- `AppShell` gates on profile load and redirects to `/onboarding` until `onboarding_completed_at` is set.

## Security model

1. **Database:** RLS on every table (owner-only `select/insert/update/delete`, `with check` on writes); `user_id` defaults to `auth.uid()`; composite foreign keys `(parent_id, user_id)` stop rows referencing another user's records; `check` constraints bound lengths and enumerations; `anon` has no table privileges. Verified by `supabase/tests/10_rls.test.sql`.
2. **Storage:** private `avatars` bucket; objects must live under `<uid>/`; MIME and size limits; display via signed URLs.
3. **Server:** service-role key used only in `/api/account` after verifying the session; never sent to the browser.
4. **Input:** Zod validation in forms and repositories; React escapes output; no `dangerouslySetInnerHTML` except the static accent-colour bootstrap script.
5. **Headers:** `X-Frame-Options: DENY`, `nosniff`, HSTS, strict referrer policy, restrictive permissions policy.
6. **Secrets:** only `.env.example` is committed.
7. **Outbound requests:** user-supplied URLs (integrations, calendar feeds) go through `src/lib/integrations/safe-fetch.ts`; LMS tokens are used for one request and never persisted or logged.

Phase 8 added a Content Security Policy, cross-site request rejection and rate limits on every API route, and an append-only audit log. Details and trade-offs: [SECURITY](SECURITY.md).

## Decisions

| # | Decision | Why |
| --- | --- | --- |
| 1 | Repository interface with Supabase and local implementations | Lets the product run (and be tested) without credentials; isolates UI from the backend; makes the demo honest instead of hardcoded. |
| 2 | Client-side data access with RLS rather than server actions | RLS is the real authorisation boundary either way; client access gives optimistic UI and avoids duplicating every query on the server. Server code is reserved for privileged operations. |
| 3 | Domain types mirror column names | No mapping layer between DB rows, local storage and UI. |
| 4 | Wall-clock time in the profile's time zone | Timetables are local wall-clock events; this avoids DST and server-zone bugs. |
| 5 | Small per-user dataset loaded whole (semesters, courses, sessions) | Simple, fast and correct for Phase 1 volumes; paginated queries will be introduced with notes/documents. |
| 6 | Static placeholder pages per planned module | Compatible with Cache Components prerendering, and each is replaced when the module ships. |
| 7 | Defer heavy libraries to their phase | Keeps the bundle and dependency surface minimal. |
| 8 | Generic entity CRUD for Phase 2+ tables (`list/create/createMany/update/remove` keyed by table name, validated by `ENTITY_SCHEMAS`) | Eleven new tables without 100+ hand-written methods per backend. Cross-field rules (`ENTITY_RULES`) run on the merged row, so partial updates can't produce invalid records. |
| 9 | Local cascades from a declarative relation map, verified against the SQL | Browser workspaces behave exactly like the database on delete; a unit test parses every foreign key in the migrations and fails if the map drifts. |
| 10 | Calendar derives classes, exams and deadlines instead of copying them | One source of truth: editing a timetable or an exam date updates the calendar automatically. |
| 11 | Custom calendar instead of FullCalendar | Smaller bundle, full control over design and accessibility, and a recurrence/ICS model that matches Academia's wall-clock time handling. Layout, recurrence and ICS are pure functions with tests. |
| 12 | Grade engine is pure TypeScript with exhaustive tests; UI and simulator call the same function | The simulator, charts, dashboard and GPA can never disagree with each other, and AI is never involved in arithmetic. |
| 13 | University rules as adapters (`src/lib/universities/<id>/rules.ts` implementing `UniversityRules`) over shared academic-record maths | IUS is the first; adding a university means a rules file and tests, not new UI. Students without a university keep the general features. |
| 15 | Document text is extracted in the browser (PDF.js text layer, plain text files) and stored as `documents.extracted_text` | Keyword search works without sending files to any server or AI service; scanned PDFs are flagged "not searchable" instead of guessed. Semantic search (embeddings) is Phase 4. |
| 16 | Local workspaces keep files in IndexedDB behind a `FileStore` interface; Supabase uses a private bucket with signed URLs | localStorage can't hold binaries. The `Repository` exposes `uploadDocumentFile / documentFileUrl / deleteDocumentFile`, so UI code is identical in both modes. |
| 17 | Notes store Tiptap JSON plus a plain-text projection; `[[links]]` are plain text resolved on save into `note_links` | Content stays portable (Markdown export is a pure function), links survive renames of unrelated notes, and backlinks are a simple indexed query. |
| 18 | AI retrieval is lexical (BM25) in the browser, with citations verified against the excerpts sent | Works identically in local and cloud mode, sends the minimum data, and makes every citation checkable. Embeddings can be added later behind the same `selectContext` interface. |
| 19 | FSRS-5 implemented in-house as a pure function (`src/lib/domain/fsrs.ts`) with default parameters and no interval fuzz | Deterministic, testable schedules that work offline in local mode; no dependency on a scheduling package. |
| 20 | Mastery is computed, not stored | Estimates always reflect current evidence and can explain themselves; nothing to keep in sync. |
| 21 | Knowledge map as a layered layout instead of React Flow | Prerequisite graphs per course are small; a levelled list is accessible (real buttons, keyboard, screen readers) and avoids a large canvas dependency. |
| 22 | The study planner is a deterministic constraint scheduler; AI only comments on a proposal | Plans are reproducible and explainable, never change data without approval, and work without AI. |
| 23 | Notifications are derived from data with dedupe keys and stored per user | Idempotent regeneration on load; read/dismissed state persists; no background job or push service required. |
| 24 | Citation formatting is deterministic code (`citations.ts`), never AI | Bibliographies must be exactly right and reproducible; AI writing feedback is advice only and never edits the draft. |
| 25 | Study groups use security-definer functions (`create_group`, `join_group`) plus an `is_group_member()` helper in RLS | Joining by invite code needs to read a group the caller isn't yet a member of, without exposing other groups; the helper avoids recursive policies. Groups are Supabase-only because they are shared between people. |
| 26 | The public portfolio is read with the anonymous key and dedicated `anon` RLS policies | Only rows explicitly marked public are reachable; no service-role key is involved in public pages. |
| 27 | Integrations fetch on the server through `safeGet` (HTTPS only, public addresses checked at connect time, no redirects, timeout, size cap) and never store tokens | Prevents SSRF and DNS rebinding against internal services; there is no token table to leak. OAuth providers (Google, Microsoft) need operator-registered apps and are labelled "Not configured". |
| 28 | Static CSP (inline scripts allowed, everything else strict) instead of per-request nonces | Nonces force every page to render per request and are incompatible with Partial Prerendering; the static policy still blocks foreign scripts, plugins, framing and exfiltration to unknown origins. |
| 29 | Audit log written by database triggers, not by app code | Events are recorded even if a client is modified; users can read but never edit their trail. App-reported events are allow-listed and labelled. |
| 30 | Lightweight in-house i18n (typed dictionary + `useT`) rather than a framework | The interface language is a profile preference applied client-side, which keeps pages prerenderable without locale routing; a test enforces complete, placeholder-consistent dictionaries. |
| 31 | Hand-written service worker (network-first pages, cache-first build assets) | Small and auditable; never caches API, auth, other origins or public pages, and clears pages on sign-out. |
| 14 | University catalogs are static versioned JSON in `public/data/<id>/`, not database tables | Public, identical for everyone, versioned by retrieval date; no RLS needed and CDN-cacheable. Importing copies the scheme into the student's own rows, so refreshing the catalog never changes an enrolled course. See [IUS integration](IUS_INTEGRATION.md). |

## AI architecture (Phase 4)

```
browser                                   server (/api/ai/*)                 Anthropic API
───────                                   ──────────────────                 ─────────────
notes + document text ─► chunk + BM25 ─► top excerpts (≤12) ─► authorize ─► claude-opus-5-5
 (src/lib/domain/retrieval.ts)            + question/history    rate-limit   (fallbacks: default)
                                                                 prompts
answer + [n] ◄─ buildCitations ◄──────── SSE text stream ◄──────────────────┘
```

- **Keys are server-only.** `src/lib/ai/server.ts` (imports `server-only`) reads `ANTHROPIC_API_KEY`; `/api/ai/status` tells the UI whether AI is configured, and every AI surface shows an "isn't set up" state otherwise. Students can switch AI off (`user_preferences.ai_enabled`); then nothing is sent.
- **Access control.** Same-origin only. With Supabase configured, a signed-in user is required (browser-only workspaces are refused unless `AI_ALLOW_LOCAL_WORKSPACES=true`). Per-user/IP limits per instance: `AI_REQUESTS_PER_MINUTE` (10) and `AI_REQUESTS_PER_DAY` (150).
- **Retrieval runs in the browser**, where local workspaces keep their data: sources are chunked (~1,200 chars, 200 overlap, PDF page breaks kept), ranked with BM25, and only the selected excerpts are sent. The server re-validates sizes. Semantic (embedding) search is not implemented: Anthropic offers no embedding model, and adding a second provider is left to the operator (see ROADMAP).
- **Citations are verified**: the answer's `[n]` markers are matched to the excerpts actually sent; unknown numbers are shown as `[n?]` with a warning instead of a fake source. Citations jump to the PDF page in Study Studio.
- **Prompt-injection defences**: sources and documents are wrapped in delimiters, tags inside them are stripped, the system prompt states they are data not instructions, the model has no tools, and every structured answer is re-validated with Zod before the UI sees it.
- **Structured extraction** (`/api/ai/extract`): syllabus and timetable proposals use structured outputs (`betaZodOutputFormat`) with the schemas in `src/lib/domain/ai-import.ts`, then deterministic review (`reviewSyllabus`, `matchCourse`, `proposedConflicts`). Nothing is saved until the student confirms; creation rolls back on failure.
- **Never AI for arithmetic.** Prompts forbid stating grades, GPAs or deadlines as facts; those stay in the tested domain modules.
- **Usage**: each answer/import writes an `ai_usage` row (model, input/output tokens) shown in Settings.
- **Refusals**: requests opt into server-side fallbacks (`fallbacks: "default"`); a remaining refusal is shown as such.

## Testing

| Layer | Tool | Location |
| --- | --- | --- |
| Domain logic (grades, GPA, calendar, ICS, tasks, attendance, goals), validation, repositories, navigation | Vitest | `src/**/*.test.ts` |
| Authorisation (RLS, cascades, storage policies) | psql + PostgreSQL 16 | `supabase/tests/` via `npm run test:db` |
| User flows, responsive overflow, regressions | Playwright (desktop + mobile) | `e2e/smoke.spec.ts`, `e2e/phase2.spec.ts` |
| Accessibility (WCAG 2.x A/AA, serious + critical) | axe-core | `e2e/a11y.spec.ts` |
