# Notifications

Reminders are planned and sent **by the server**, so they arrive while the app
is closed. The browser only shows what it receives (`public/sw.js`).

## Flow

```
Browser                         Server (Next.js route handlers)            PostgreSQL
───────                         ───────────────────────────────            ──────────
GET  /api/push/config  ───────► VAPID public key, enabled?
pushManager.subscribe()
POST /api/push/register ──────► create device (random token, SHA-256 stored) ─► devices
                                upsert subscription                          ─► push_subscriptions
                                plan next 3 days                             ─► notification_jobs
PUT  /api/push/prefs   ───────► save prefs, re-plan (cancel orphans)
POST /api/push/test    ───────► queue + send one test push
GET  /api/push/status  ───────► nearest 12 jobs with state

Cron (every minute)
GET|POST /api/cron/notifications ─► planDue(): devices with no plan or plan > 1 h old
  Authorization: Bearer CRON_SECRET  dispatchDue(): claim due jobs (FOR UPDATE SKIP LOCKED),
                                     encrypt (RFC 8291 aes128gcm), sign (VAPID),
                                     POST to the push service, record delivery
```

The device token is the only credential. It is generated on the server
(32 random bytes), returned once, stored in the browser's `localStorage`, and
kept on the server only as a SHA-256 hash.

## Guarantees and how they are enforced

| Concern | Mechanism | Tested in |
|---|---|---|
| Independent of the app being open | Server-side plan + cron dispatch | `scheduler.int.test.ts` |
| Time zones / DST | Jobs are planned in the city's IANA zone (`zonedInstant`) | `notifications.test.ts` |
| Duplicates | `dedupe_key = device\|category\|ref\|template` unique; re-planning is a diff | "re-planning never duplicates jobs" |
| Rescheduling | Prefs change → re-plan; reviewer changes an event date → DB trigger cancels pending jobs and marks devices for re-planning | "reschedules when a reviewer confirms a different official date" |
| Concurrent dispatchers | `FOR UPDATE SKIP LOCKED` + state guard | "two concurrent dispatchers send each job exactly once" |
| Crashed dispatcher | `sending` jobs older than 10 min (DB clock) return to `pending` | "recovers jobs stuck in 'sending' after a crash" |
| Retries | 1, 5, 30 min back-off on 429/5xx/network, then `failed` (4 attempts) | "retries 503 with back-off 1/5/30 min, then fails" |
| Expired subscriptions | 404/410 → `expired_at` set, no further sends | "expires a subscription on 410…" |
| Official prayer times | Prayer, sehur and iftar reminders use the official table (IZ BiH via vaktija.ba, Diyanet), refreshed from the source every 12 h; dates without an official table get no prayer reminder instead of an estimated one | "plans prayer reminders at the official IZ BiH time…", "uses Diyanet for Türkiye…", "never plans prayer reminders at estimated times…" |
| Stale reminders | Prayer/sehur/iftar dropped if > 15 min late; others if > 6 h | "drops stale prayer reminders instead of sending them late" |
| Quiet hours | Shifted to the end of the window; prayer, sehur and iftar exempt | `notifications.test.ts` |
| Per-category control | 12 categories, event offsets 7/3/1/0, per-event off switch, custom reminders | `notifications.test.ts` |
| Delivery tracking | `notification_deliveries` row per attempt with HTTP status | "delivers an encrypted, VAPID-signed push…" |
| Unverified content | Production content mode is the default: only `published` templates/texts are sent. "Published" means a reviewer published exactly this text in the admin panel (checksum match); editing the text in code un-publishes it automatically. Publishing or unpublishing re-plans every device. | `notifications.test.ts`, `admin.int.test.ts` |
| Official dates | Reminders use the official IZ BiH / Diyanet date once a reviewer records it; recording or reverting a date cancels and re-plans affected reminders. | `scheduler.int.test.ts` |

## Platform limits (Web Push, December 2026)

- **iOS / iPadOS**: Web Push works only from 16.4 onwards and only after the user
  adds the app to the home screen and opens it from there. Permission must be
  requested from a tap. The app detects a non-installed iPhone and explains this.
- **Android**: works in Chrome, Firefox, Samsung Internet and Edge. Battery
  saving and "Doze" may delay delivery by several minutes; the `Urgency: high`
  header is set for prayer and sehur reminders to reduce this, but it is not a
  guarantee.
- **No custom sound** (e.g. adhan) and **no silent/background push** on the web.
  An adhan sound requires a native wrapper (planned Phase 3, Capacitor).
- **Desktop**: delivered only while the browser is running.
- Users can revoke permission at any time in browser settings; the next send
  then gets 404/410 and the subscription is expired.

## Setup

1. Database: apply `supabase/migrations/*.sql` (PostgreSQL 15+, or a Supabase project).
2. VAPID keys:
   ```bash
   npx web-push generate-vapid-keys
   ```
3. Environment (see `.env.example`): `DATABASE_URL`, `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` or `https:` contact),
   `CRON_SECRET` (≥ 32 characters, e.g. `openssl rand -base64 32`).
   Without these the API answers `503 push_unavailable` and the UI says
   notifications are not configured — nothing pretends to work.
4. Cron, once a minute, any of:
   - **Vercel Cron** (Pro plan for per-minute schedules) calling
     `GET /api/cron/notifications` — Vercel sends `Authorization: Bearer $CRON_SECRET`.
   - **Supabase** `pg_cron` + `pg_net`:
     ```sql
     select cron.schedule('seher-push', '* * * * *', $$
       select net.http_post('https://<host>/api/cron/notifications',
         headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>'));
     $$);
     ```
   - Any external scheduler (GitHub Actions is too coarse: ≥ 5 min, best effort).

## Known limitations

- Rate limits (`createLimiter`) are in memory, per server instance. On
  serverless platforms they are best-effort; put a WAF/edge rate limit in front
  for public launch.
- Planning horizon is 3 days and re-planned hourly; a reviewer's date change
  takes effect on the next cron tick.
- If the browser rotates a subscription (`pushsubscriptionchange`) the worker
  cannot re-register by itself (it has no access to the device token); the app
  re-registers the next time it is opened.

## What has been verified, and how

- Unit tests: planner, quiet hours, reconcile, retry/stale rules.
- `npm run test:db` (13 tests, real PostgreSQL 16): migrations, RLS for
  `anon`/`authenticated`, the publish-requires-approval trigger, the scheduler,
  delivery with real aes128gcm encryption and VAPID signing (decrypted by the
  test as a browser would), retries, expiry, crash recovery, concurrency and API
  protections.
- Manual full-stack run: production build + PostgreSQL + the real UI in Chromium,
  delivering over HTTPS to a local stand-in push service, which decrypted the
  test notification. Headless Chromium has no push service, so the browser's
  `pushManager.subscribe` was stubbed in that run.
- **Not yet verified:** delivery through the real FCM / Mozilla autopush / Apple
  push services on physical Android and iOS devices. Do that on a staging
  deployment before launch.
