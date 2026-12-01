# Deployment

Academia is a Next.js 16 app backed by Supabase (PostgreSQL, Auth, Storage). It also runs with no backend at all in browser-only mode.

## 1. Supabase

1. Create a project. Under **Authentication → URL configuration**, set the site URL and add `<your-url>/auth/callback` to the redirect allow-list.
2. Apply every file in `supabase/migrations/` in order, either with `supabase db push` or by running them in the SQL editor. Never edit an applied migration; add a new one.
3. Optional: enable Google sign-in under **Authentication → Providers**.
4. Storage buckets (`avatars`, `documents`) and their policies are created by the migrations.

## 2. Environment variables

Copy `.env.example`. In production:

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | public | Production URL, used in auth emails |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Also used to build the Content Security Policy |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret, server only** | Only used by account deletion |
| `ANTHROPIC_API_KEY` | **secret, server only** | Optional; enables AI features |
| `AI_REQUESTS_PER_MINUTE`, `AI_REQUESTS_PER_DAY`, `AI_ALLOW_LOCAL_WORKSPACES` | server | Optional AI limits |

Never commit `.env.local`. Only `.env.example` (placeholders) is in the repository.

## 3. Hosting (Vercel or any Node host)

- **Vercel:** import the repository; the framework preset is detected. Add the variables above (mark secrets as sensitive).
- **Self-hosted:** `npm ci && npm run build && npm start` behind a TLS-terminating reverse proxy that sets `X-Forwarded-For`. Node.js 20.9+.

## 4. Before going live

- [ ] `npm run check`, `npm run build`, `npm run budget`, `npm run test:e2e` and `npm run test:db` pass (CI runs them all; see `.github/workflows/ci.yml`).
- [ ] Migrations applied; RLS enabled on every table (the migrations do this).
- [ ] HTTPS only; HSTS is sent by the app.
- [ ] Response headers present: `Content-Security-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Referrer-Policy`, `Strict-Transport-Security` (check with `curl -I`).
- [ ] Rate limits: the built-in limiter is per server instance and in memory. On serverless/multi-instance hosting, also enable the platform's firewall/rate limiting for `/api/*` (e.g. Vercel Firewall rules) so limits hold across instances.
- [ ] Supabase: enable leaked-password protection and email rate limits in the dashboard; set a strong SMTP sender.
- [ ] Backups: Supabase point-in-time recovery (paid plans) or scheduled `pg_dump`.
- [ ] Audit-log retention (optional): schedule `delete from public.audit_logs where created_at < now() - interval '1 year';` with `pg_cron` if you want a retention limit.

## 5. Updating

1. Apply new migrations first (they are additive).
2. Deploy the app.
3. The service worker updates itself on the next visit (`/sw.js` is served with `no-cache`); bump `VERSION` in `public/sw.js` when you change its caching rules.

## 6. Rollback

Redeploy the previous build. Migrations are additive and remain compatible with the previous version; if one must be reverted, write a new down-migration rather than editing history.
