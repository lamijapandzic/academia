# Security

This document records the Phase 8 security review and the controls in place. Report vulnerabilities privately to the repository owner rather than in public issues.

## Data protection

| Control | Where |
|---|---|
| Row Level Security on every table; owner-only policies with `with check`; composite foreign keys `(parent_id, user_id)` so rows can't point at another user's data | `supabase/migrations/`, tested in `supabase/tests/` |
| Public data only by explicit opt-in (portfolio rows marked public), readable by `anon` through dedicated policies | Phase 7 migration |
| Shared data (study groups) only through `security definer` functions with membership checks | `create_group`, `join_group`, `is_group_member` |
| Private storage buckets with per-user paths and short-lived signed URLs | `avatars`, `documents` |
| Account deletion removes the auth user (rows cascade) **and** the user's files in both buckets | `src/app/api/account/route.ts` |
| Append-only audit log readable by its owner; written by database triggers and an allow-listed function | `audit_logs`, Settings → Account → Security activity |

## Application

| Control | Where |
|---|---|
| Content Security Policy: same-origin scripts, styles, workers and connections plus the configured Supabase project; no plugins (`object-src 'none'`), no framing (`frame-ancestors 'none'`), forms only to this origin | `src/lib/security/headers.ts` |
| Other headers: HSTS, `nosniff`, `X-Frame-Options: DENY`, strict referrer policy, Permissions-Policy (camera/geolocation off, microphone only for this origin), COOP `same-origin` | same |
| Cross-site request rejection on every state-changing API route | `isCrossOrigin` in `src/lib/security/rate-limit.ts` |
| Rate limits (bounded memory): AI 10/min and 150/day per user, integrations 10/min, syllabus import 6/min plus a 10 s upstream gap, account deletion 5/hour, browser-reported audit events 30/min | routes under `src/app/api/` |
| Outbound requests to user-supplied URLs: HTTPS only, standard port, no credentials in URL, every resolved address checked at connect time (blocks private, loopback, link-local/metadata, CGNAT and mapped IPv6), no redirects, 10 s timeout, size cap | `src/lib/integrations/safe-fetch.ts` |
| Secrets server-only (`SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`); LMS tokens used for one request and never stored or logged | `.env.example`, integrations route |
| Validation at every boundary with Zod; repositories re-validate; database `check` constraints | `src/lib/domain/schemas.ts` |
| Output: React escaping; the only raw HTML is KaTeX output with `trust: false` and the static accent bootstrap script | `rich-answer.tsx`, `math-preview.tsx`, `layout.tsx` |
| AI: same-origin only, sign-in required with Supabase, data minimised to retrieved excerpts, citations verified, never used for grades or schedules | `src/lib/ai/server.ts` |

## Known trade-offs

- **CSP allows inline scripts** (`'unsafe-inline'`). Nonces require rendering every page per request, which Next.js documents as incompatible with the Partial Prerendering this app uses. All other directives are strict. Revisit if Next.js ships hash-based CSP for prerendered pages as stable.
- **In-memory rate limits** are per instance; add platform rate limiting in multi-instance deployments (see DEPLOYMENT.md).
- **Browser-only workspaces** keep data in localStorage/IndexedDB, unencrypted, on that device. The UI says so; anyone with access to the browser profile can read it.
- **Sign-in events** are recorded by the app after a successful sign-in; failed attempts are visible only in Supabase's auth logs.

## Review checklist for new features

1. New table → RLS, owner policies with `with check`, composite FKs, tests in `supabase/tests/`.
2. New API route → `isCrossOrigin`, a limiter, Zod-validated input, no secrets in responses or logs.
3. Any fetch of a user-supplied URL → `safeGet`.
4. Any new third-party origin → add it to the CSP deliberately.
5. Any `dangerouslySetInnerHTML` → justify in a comment and ensure the input can't carry HTML.
