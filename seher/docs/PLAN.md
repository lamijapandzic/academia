# Seher — product, architecture and delivery plan

Status: Phases 1–4 built (see the table in §7 for what each still needs). This document is the source of truth for scope;
anything not marked **built** below does not exist yet.

## 1. Naming

| # | Name | Root and meaning | Pronunciation (BS / TR) | Brand notes |
|---|------|------------------|-------------------------|-------------|
| 1 | **Seher** ★ | Arabic *saḥar* → BS/TR *seher*: the last part of the night before dawn, the time of istighfar (Āl ʿImrān 3:17, adh-Dhāriyāt 51:18) and of sehur | SEH-her / se-HER — identical spelling in both languages | Time + worship + quiet. Two syllables, no diacritics, works internationally. Also a given name, so check trademark classes 9/42 before launch. |
| 2 | Vakit | *waqt* → TR *vakit*, BS *vakat*: appointed time (an-Nisāʾ 4:103) | VAH-kit | Directly about prayer times; the BS form differs (vakat), and "Vaktija" is an established BS brand — confusion risk. |
| 3 | Huzur | *ḥuḍūr* → BS/TR *huzur*: inner peace, presence | hoo-ZOOR | Warm and recognisable in both languages; very common word, hard to own. |
| 4 | Hilal | *hilāl*: the new crescent that opens each Hijri month | hee-LAHL | Ties perfectly to the calendar; heavily used by charities and companies. |
| 5 | Mevakit | *mawāqīt*: the appointed times | meh-vah-KEET | Elegant, historic Ottoman term (muvakkithane); harder for younger BS users. |
| 6 | Rahle | *raḥl* → BS *rahla*, TR *rahle*: the folding Qur'an stand | RAH-leh | Distinctive object, beautiful icon potential; implies a Qur'an reader, which v1 deliberately is not. |
| 7 | Sakina | *sakīna*: tranquillity sent down to the hearts (al-Fatḥ 48:4) | sah-KEE-nah | Lovely meaning; widely used name in apps and products. |
| 8 | Lejl / Leyl | *layl*: night (blessed nights) | LAYL | Short and poetic; spelling differs between BS (lejl) and TR (leyl). |
| 9 | Mihrab | *miḥrāb*: the prayer niche that shows the qibla | MEEH-rahb | Strong shape for a logo (arch); more architectural than everyday. |
| 10 | Emanet | *amāna*: trust, something held in care | eh-MAH-net | Fits the "trusted companion" promise; less obviously about time or worship. |

**Recommendation: Seher.** It names the most blessed hour of the day, connects
to sehur in Ramadan, reads and sounds the same in Bosnian and Turkish, and has
a natural visual: the thin crescent and first light over a dark horizon.
Rejected on purpose: *Kandil* (strong in TR for blessed nights, but also a
politically loaded place name in Türkiye).

## 2. Brand identity (built: `src/app/globals.css`, `src/components/brand/`)

- **Mark:** a slim crescent cupped under a single eight-pointed star point
  (from the *rub el hizb* octagram), drawn as one stroke weight. Works at 16 px.
- **Icon:** the mark in ivory on deep emerald, 22% corner radius (maskable safe
  zone respected).
- **Palette:** emerald 900 `#0E3B2E` (primary), emerald 700 `#1F5E4A`, ivory
  `#FAF6EE` (background), beige `#EFE7D8` (surface-2), muted gold `#B08D4F`
  (accent only: active states, the next prayer, the brand star), ink `#1C2421`.
  Dark mode: night `#0B1512`, surface `#12201B`, ivory text `#ECE6D9`, gold
  `#C9A86A`. All text pairs ≥ 4.5:1.
- **Typography:** *Fraunces* (display, soft serif) for headings and numerals of
  the countdown, *Inter* for UI, *Amiri* for Arabic. Loaded with `next/font`,
  self-hosted, no runtime calls to Google.
- **Pattern:** one octagram lattice at 4–6 % opacity, used only in the hero
  and on the splash — never behind body text.
- **Motion:** 150–300 ms ease-out; disabled under `prefers-reduced-motion`.

## 3. Platform truth: PWA vs native

| Capability | PWA (Android Chrome) | PWA (iOS Safari ≥ 16.4) | Needs native |
|---|---|---|---|
| Install to home screen, splash, offline cache | yes | yes (Add to Home Screen only) | — |
| Web Push while app closed | yes | yes, **only after install**, no silent push | — |
| Exact-time local alarms without a server | no | no | yes (AlarmManager / UNNotification) |
| Adhan as notification sound | no (system sound only) | no | yes |
| Home-screen widgets | no | no | yes (Glance / WidgetKit) |
| Background geolocation | no | no | yes |

Consequence: every scheduled notification is sent **from the server** via Web
Push (VAPID). The app being open is never required. Adhan audio plays only
inside the open app; widgets ship with a native wrapper (Capacitor) in a later
phase and are labelled "unavailable on web" until then.

## 4. Architecture

```
Next.js 16 (App Router, TypeScript strict, Tailwind v4)
 ├─ PWA shell: manifest, service worker (precache shell + last 40 days of data)
 ├─ Domain (pure, tested): hijri.ts, prayer-calc.ts, events.ts, time.ts
 ├─ Data sources (interface PrayerTimeSource):
 │    official-izbih  → IZ BiH vaktija data (Phase 1b, needs data agreement)
 │    official-diyanet→ Diyanet Awqat Salah API (Phase 1b, needs API account)
 │    calculated      → astronomical estimate, ALWAYS labelled "procjena/tahmini"
 ├─ Supabase: Postgres + RLS + Auth (magic link) — preferences, tracker, admin
 ├─ Scheduler: Supabase cron (pg_cron) every minute → `notification_jobs`
 │    → Edge Function `dispatch-push` (web-push, VAPID) → delivery log
 └─ Admin (Phase 4): /admin, role = editor | reviewer | admin, audit trigger
```

Principles: domain code never depends on React; the UI talks to a repository
interface, not to Supabase; every religious item carries source + verification
state; nothing reaches users unless `status = 'published'`.

## 5. Database design (draft: `supabase/migrations/0001_init.sql`)

- **Reference:** `languages(code)`, `countries(code, calendar_authority)`,
  `locations(id, country, name_bs, name_tr, lat, lon, tz, izbih_id, diyanet_id)`.
- **Prayer times:** `prayer_days(location_id, date, fajr, sunrise, dhuhr, asr,
  maghrib, isha, source enum('izbih','diyanet','calculated'), fetched_at)`,
  unique (location_id, date, source).
- **Calendar:** `event_types(slug, category, fasting)`;
  `event_occurrences(event_type, country, gregorian_date, hijri_date,
  status enum('estimated','announced','confirmed'), authority_ref,
  verified_by, verified_at)`, unique (event_type, country, hijri year).
- **Content:** `sources(id, kind enum('quran','hadith_collection','authority',
  'scholarly'), title, citation)`;
  `content_items(id, kind enum('hadith','dua','event_text','reminder'),
  arabic, transliteration, source_id, reference, grading,
  evidence_type enum('quran','sahih_sunnah','hasan','scholarly','local_tradition','disputed'),
  status enum('draft','awaiting_verification','verified','published','archived'))`;
  `content_translations(item_id, lang, body, explanation, status)`;
  `verifications(item_id, reviewer_id, decision, note, at)`;
  `audit_log(table, row_id, actor, action, before, after, at)` (trigger).
- **Users:** `profiles(user_id, lang, location_id, country, quiet_from,
  quiet_to)`; `notification_prefs(user_id, category, enabled, offsets int[])`;
  `push_subscriptions(user_id, endpoint unique, p256dh, auth, expired_at)`.
- **Notifications:** `notification_templates(category, offset_days, lang, body,
  status)`; `notification_jobs(user_id, dedupe_key unique, send_at timestamptz,
  payload, state enum('pending','sent','failed','cancelled'), attempts)`;
  `notification_deliveries(job_id, subscription_id, http_status, at)`.
- **Tracker:** `worship_days(user_id, date, prayers jsonb, fasted bool,
  dhikr_count int)` — private, owner-only RLS, never aggregated across users.
- **Admins:** `staff(user_id, role)`; RLS uses `is_staff(role)` helpers.

Duplicate prevention: `dedupe_key = user|event_occurrence|offset`. When an
occurrence date changes, a trigger cancels pending jobs for it and the
planner re-creates them. Expired subscriptions (HTTP 404/410) get
`expired_at` and are skipped. Retries: 3 attempts, back-off 1/5/30 min.

## 6. Accuracy policy

- Hijri dates in the app are computed with the Umm al-Qura calendar (ICU) and
  shown as **estimated** until a reviewer confirms the IZ BiH or Diyanet
  announcement for that country. The UI never says "official" for an estimate.
- Prayer times from the calculator are labelled **estimate** with the method
  named. Official timetables replace them once an official source is wired in
  and tested.
- Religious texts in this repository are marked `awaiting_verification`; the
  UI shows that state. Nothing is presented as reviewed until a named reviewer
  has approved it in the admin workflow (Phase 4).

## 7. Phases

| Phase | Scope | State |
|---|---|---|
| 1 | Naming, design system, shell, onboarding, BS/TR switching, home, calendar, prayer times (calculated, labelled) | **built** |
| 1b | Official IZ BiH + Diyanet timetable ingestion | planned — needs data access |
| 2 | PostgreSQL schema (Supabase-compatible), Web Push + scheduler, event reminders, daily hadith, duas, tasbih | **built** — needs a provisioned database, VAPID keys and a cron; device delivery via real push services still to test |
| 3 | Ramadan centre, worship tracker, offline improvements, Capacitor wrapper for widgets | **built** except widgets: home-screen widgets and adhan sound need a native (Capacitor) app; the PWA offers manifest shortcuts instead |
| 4 | Admin + verification workflow, audit, security review, e2e + a11y tests | **built** — needs named qualified reviewers; staff 2FA recommended before launch (`docs/SECURITY.md`) |
