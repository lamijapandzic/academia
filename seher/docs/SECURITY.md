# Security review

Scope: the Seher PWA, its API routes (`src/app/api`), the scheduler and the
PostgreSQL schema (`supabase/migrations`). Reviewed December 2026.

## Threat model in one paragraph

Users are anonymous. The only personal data on the server is a device's
notification settings (language, city, categories) and its push subscription.
Everything personal — name, worship tracker, tesbih counts — stays in the
browser's `localStorage` and is never sent. The valuable assets are therefore
(1) **the integrity of religious content and dates** (nothing unreviewed may be
published, and no one may publish without leaving a trace), (2) the push
subscriptions (abuse could spam users), and (3) staff accounts.

## Controls

| Area | Control | Where | Tested |
|---|---|---|---|
| Content integrity | Publishing requires an approving review **of the exact text** (SHA-256 of the canonical content). Any change to a text sends it back to review. Enforced in TypeScript *and* by database triggers. | `content-admin.ts`, `0003_admin.sql` | `admin.int.test.ts`, `registry.test.ts`, `notifications.test.ts` |
| Content mode | By the owner's choice the deployed app shows texts awaiting review, each labelled (`next.config.ts`); `NEXT_PUBLIC_CONTENT_MODE=production` shows only reviewer-published texts. Notifications only ever carry reviewer-published texts. | `content/mode.ts`, `content/review.ts`, planner | `mode.test.ts`, `notifications.test.ts` |
| Database TLS | With `DATABASE_CA` the connection is verified against the provider's root certificate, host name included; URL ssl options cannot weaken it. | `server/db.ts` | `db.test.ts`; manual check against a private-CA server (wrong CA and wrong host refused) |
| Official dates | Only reviewers; a mandatory source reference; dates more than 3 days from the astronomical estimate are rejected as likely typos; every change reschedules affected reminders. | `recordDate`, trigger | `admin.int.test.ts`, `scheduler.int.test.ts` |
| Audit | Every change to content, reviews, dates and staff is written to `audit_log` with the actor (via `set_config('app.actor')` per transaction). Reviews and the audit log are append-only (update/delete raise). Password hashes are stripped from audit snapshots. | `0003_admin.sql` | `admin.int.test.ts` |
| Staff authentication | scrypt (N=16384, r=8, p=1, 16-byte salt); 12+ character passwords; one-time initial passwords that must be changed; 5 failed attempts → 15-minute lock; equal work for unknown emails; IP rate limit on login. | `auth.ts` | `admin.int.test.ts` |
| Sessions | 256-bit random token, only its SHA-256 stored; `HttpOnly; SameSite=Strict; Secure` (on HTTPS) cookie; 12 h absolute lifetime; password change signs out other sessions; disabling an account deletes its sessions. | `auth.ts`, `admin-api.ts` | `admin.int.test.ts` |
| Authorisation | Roles editor < reviewer < admin checked on every admin route; the action table is the single source of allowed transitions. | `admin-api.ts`, `TRANSITIONS` | `admin.int.test.ts` |
| CSRF | All state-changing routes reject cross-origin `Origin`; staff cookie is `SameSite=Strict`; device API uses a bearer token, not cookies. | `http.ts` | both integration suites |
| Device tokens | 32 random bytes, only SHA-256 stored, sent as `Authorization: Bearer`. | `devices.ts` | `scheduler.int.test.ts` |
| Input validation | zod schemas on every body; 16 KB body limit; push endpoints must be `https://`; content keys and dates validated by regex. | `http.ts`, `api.ts`, `admin-api.ts` | integration |
| Database | RLS on every table. Devices, subscriptions, jobs, staff sessions have no client policies (server connection only). Clients can read only published content. | `0001`, `0003` | "RLS" test |
| Cron | Shared secret ≥ 32 chars, compared in constant time. | `api.ts` | integration |
| Headers | CSP (`default-src 'self'`, no third-party origins, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, COOP, `nosniff`, strict referrer, permissions policy, `noindex` on `/admin`. | `next.config.ts` | e2e (pages load without CSP errors) |
| Outbound requests | The server contacts only fixed hosts (`api.vaktija.ba`, `namazvakitleri.diyanet.gov.tr`) with ids from the app's own city table, never a user-supplied URL; 15 s timeout, one retry, 5-minute back-off after failures; responses are schema-checked and every day must have six ordered times before use. `/api/vakat` is rate-limited and rejects cross-origin requests. | `server/official-times.ts`, `server/vakat-api.ts` | `official-times.test.ts`, `vakat-api.test.ts` |
| Service worker | Never caches `/api/*` or `/admin`. | `public/sw.js` | e2e offline test |

## Known limitations / accepted risks

- **`script-src 'unsafe-inline'`**: pages are statically prerendered, so
  per-request nonces are impossible; Next.js needs inline bootstrap scripts.
  Mitigation: no user-generated HTML is ever rendered (React escapes all text),
  and no third-party script origin is allowed.
- **In-memory rate limits** are per server instance. Behind several instances
  or serverless, add an edge/WAF limit (e.g. Vercel Firewall, Cloudflare).
- **Account lockout** can be triggered by someone who knows a staff email
  (denial of service for 15 minutes). Accepted in exchange for brute-force
  resistance; staff emails should not be published.
- **No 2FA for staff yet.** Recommended before launch: TOTP or WebAuthn for
  reviewer and admin roles.
- **Database credentials**: the server uses one connection role that bypasses
  RLS (like Supabase's service role). Keep `DATABASE_URL` server-side only.
- The anonymous device token in `localStorage` can be read by any script on the
  origin; with the CSP above, that means only first-party code.

## Checklist before public launch

1. `NEXT_PUBLIC_CONTENT_MODE` unset (production), and a named reviewer has approved and
   published the texts that should be visible.
2. Create the first admin with `npm run admin:create`, then create reviewer
   accounts in the panel; never share accounts.
3. HTTPS only; set `VAPID_SUBJECT` to a real contact.
4. Edge rate limiting in front of `/api/*`.
5. Rotate `CRON_SECRET` and VAPID keys if they were ever exposed (rotating VAPID
   keys requires every device to subscribe again).
6. Database backups with point-in-time recovery; the audit log is the legal
   record of who published what.
