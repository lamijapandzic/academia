# Seher

A mobile-first Islamic companion (PWA) for Bosnia and Herzegovina and Türkiye:
prayer times, Hijri calendar, blessed nights and important dates, in Bosnian
(default) and Turkish.

Read [`docs/PLAN.md`](docs/PLAN.md) for the naming study, brand, architecture,
database design, platform limits and phase plan.

## What works today (Phases 1–4)

- Onboarding: language, city (geolocation → nearest supported city, or search), optional name.
- Home: greeting, Gregorian + Hijri date, city, live next-prayer countdown, today's times, next events, quick access.
- Vaktija: daily view with day navigation, monthly timetable, 101 cities (20 BiH, all 81 Turkish provincial centres) with official IZ BiH / Diyanet times; nearest city by location.
- Calendar: month grid with Hijri days, white days and Monday/Thursday markers; Hijri-year view; upcoming list;
  event pages with significance, graded evidence with references, worship, fasting rules and duas.
- Language switch (bs/tr), light/dark/system theme, installable PWA with offline shell.
- **Notifications** (server-side Web Push, see [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md)): 12 categories,
  event reminders 7/3/1/0 days before plus custom ones, prayer reminders, sehur/iftar in Ramadan, quiet hours,
  test notification and a list of planned/sent reminders. Scheduling, retries, duplicate prevention,
  expiry and rescheduling run on the server and are covered by database integration tests.
- **Daily hadith** with Arabic, translation, narrator, collection and number, grading, explanation and a 14-day archive.
- **Dua library**: 198 duas in 33 categories (morning and evening, sleep, home, wudu, mosque and adhan, in
  the prayer, witr, istikhara, food, travel, weather, illness, death, distress, debt, family, social, dhikr…)
  with Arabic, transliteration, meaning, source and grade; search; copy; count with the tesbih. The home
  screen and notifications pick the daily dua from the 31 general duas only; the library loads only on `/duas`.
- **Tesbih**: counter with targets (33/99/100/custom), rounds, daily total, vibration, selectable dhikr (11 phrases,
  each found verbatim in a vendored source); stored on the device only.
- **Zikr after prayer** (`/tasbih/zikr`): guided steps in the order taught in BiH (istighfar, Allahumme entes-selam,
  salawat, the four words, Ayat al-Kursi, 33/33/33 with a counter, tahlil, 21:107, the closing dua; optionally
  al-Falaq and an-Nas). Qur'anic and hadith wording is checked verbatim (`zikr.test.ts`); the BiH connecting
  phrases, the order and the closing dua are labelled local custom and shown in transliteration only. The
  weak hadith on counting with date stones (Tirmizi 3568) is deliberately not used.
- **Ramadan centre**: countdown before Ramadan, day N of Ramadan during it, today's sehur and iftar, full timetable
  with the last ten nights marked, and links to iftar duas, Laylat al-Qadr and reminders.
- **Worship tracker** (device only): five prayers per day, fasts (Ramadan / voluntary / qada), Quran pages, streak,
  weekly and Ramadan summaries, qada balance, JSON export/import and delete.
- **Offline**: the service worker precaches every page and event page after the first visit; app shortcuts
  (Vaktija, Kalendar, Ramazan, Tesbih).
- **Admin panel** (`/admin`): staff accounts (editor / reviewer / admin), review workflow Draft → Awaiting
  verification → Verified → Published → Archived bound to the exact text (SHA-256), recording official
  IZ BiH / Diyanet dates with a source, append-only audit log. See [`docs/SECURITY.md`](docs/SECURITY.md).
- Tests: unit (Vitest), PostgreSQL integration (migrations, RLS, scheduler, admin), Playwright end-to-end
  and axe accessibility checks on every page in light and dark mode.

## What is deliberately labelled, not faked

- **Prayer times come from the official timetables.** Bosnia and Herzegovina: the IZ BiH vaktija published by
  vaktija.ba (`api.vaktija.ba`, this and next year per location). Türkiye: Diyanet İşleri Başkanlığı's
  namazvakitleri.diyanet.gov.tr district page (31 days ahead plus the yearly table). The server fetches them
  (`/api/vakat`, CDN-cached; at most every 12 h per city, stored in `prayer_days`), the device keeps them for
  offline use and re-checks every few hours. Clock changes come from the source. Only when a table was never
  reachable does the app show an astronomical estimate (MWL), labelled as such; reminders are then not planned
  at all rather than at estimated times. Diyanet also offers an API that needs a signed application
  (awqatsalah.diyanet.gov.tr); switching to it is a change in `server/official-times.ts` only.
- **Hijri dates are Umm al-Qura estimates.** No date is shown as confirmed until a reviewer records the
  official announcement (`VERIFIED_DATES`, empty).
- **Religious texts are "awaiting verification".** They cite primary sources, but no qualified reviewer
  has approved them yet; the UI says so.
- **Arabic texts are checked against the originals automatically.** Every hadith and dua Arabic text is a
  verbatim excerpt of the first source it cites; `src/content/sources/verify.test.ts` checks this word for
  word (ignoring vowel marks) against vendored originals: hadith-api by fawazahmed0 (public domain; Buhari, Muslim in Fuad Abdulbaqi
  numbering, Tirmizi, Ebu Davud, Ibn Madže) and the Tanzil Quran Text (Simple), attributed in Settings with a link to
  tanzil.net as Tanzil's terms require. Further references may cite the same hadith in different wording,
  or its virtue. This does not verify translations, transliterations or explanations.
- **Notifications need configuration** (database, VAPID keys, cron). Without it the UI says they are not
  configured. Delivery through the real FCM / Mozilla / Apple push services has not yet been tested on devices.
- **Hadith and dua translations are awaiting review.** By the owner's choice the deployed app shows them with
  an "awaiting review" label (`next.config.ts`; `NEXT_PUBLIC_CONTENT_MODE=production` hides them again). They
  are never sent as notifications until a reviewer approves and publishes them. `npm run build:preview` makes a
  private review build that shows them with their status label; never deploy it publicly. Vercel preview
  deployments (branches other than main) use preview mode automatically; keep Vercel's Deployment Protection on.

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # typecheck + unit tests
npm run build && npm start
TEST_DATABASE_URL=postgres://… npm run test:db   # PostgreSQL integration tests
npm run build:preview && npm run test:e2e        # Playwright + axe (PLAYWRIGHT_CHROMIUM_PATH optional)
DATABASE_URL=postgres://… npm run admin:create -- you@example.org "Ime Prezime" admin
```

The first admin signs in at `/admin` with the printed one-time password and must change it.
Then: *Sinhronizuj sadržaj* (admin) loads every text into the review queue.

Copy `.env.example` to `.env.local` to configure notifications.
Deploying with Supabase + Vercel, step by step (in Bosnian): [`docs/POSTAVLJANJE.md`](docs/POSTAVLJANJE.md).
