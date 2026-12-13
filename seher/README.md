# Seher

A mobile-first Islamic companion (PWA) for Bosnia and Herzegovina and Türkiye:
prayer times, Hijri calendar, blessed nights and important dates, in Bosnian
(default) and Turkish.

Read [`docs/PLAN.md`](docs/PLAN.md) for the naming study, brand, architecture,
database design, platform limits and phase plan.

## What works today (Phases 1–2)

- Onboarding: language, city (geolocation → nearest supported city, or search), optional name.
- Home: greeting, Gregorian + Hijri date, city, live next-prayer countdown, today's times, next events, quick access.
- Vaktija: daily view with day navigation, monthly timetable, 40 cities (20 BiH, 20 TR), DST-correct.
- Calendar: month grid with Hijri days, white days and Monday/Thursday markers; Hijri-year view; upcoming list;
  event pages with significance, graded evidence with references, worship, fasting rules and duas.
- Language switch (bs/tr), light/dark/system theme, installable PWA with offline shell.
- **Notifications** (server-side Web Push, see [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md)): 12 categories,
  event reminders 7/3/1/0 days before plus custom ones, prayer reminders, sehur/iftar in Ramadan, quiet hours,
  test notification and a list of planned/sent reminders. Scheduling, retries, duplicate prevention,
  expiry and rescheduling run on the server and are covered by database integration tests.
- **Daily hadith** with Arabic, translation, narrator, collection and number, grading, explanation and a 14-day archive.
- **Dua library**: 31 duas in 17 categories with Arabic, transliteration, meaning, source and grade; search; copy.
- **Tesbih**: counter with targets (33/99/100/custom), rounds, daily total, vibration, selectable dhikr; stored on the device only.

## What is deliberately labelled, not faked

- **Prayer times are calculated estimates** (MWL 18°/17°), shown as such everywhere. Official IZ BiH and Diyanet
  timetables are not connected yet.
- **Hijri dates are Umm al-Qura estimates.** No date is shown as confirmed until a reviewer records the
  official announcement (`VERIFIED_DATES`, empty).
- **Religious texts are "awaiting verification".** They cite primary sources, but no qualified reviewer
  has approved them yet; the UI says so.
- **Notifications need configuration** (database, VAPID keys, cron). Without it the UI says they are not
  configured. Delivery through the real FCM / Mozilla / Apple push services has not yet been tested on devices.
- **Hadith and dua translations are awaiting review.** In `NEXT_PUBLIC_CONTENT_MODE=production` they are hidden
  (and not sent as notifications) until a reviewer approves and publishes them.

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # typecheck + unit tests
npm run build && npm start
TEST_DATABASE_URL=postgres://… npm run test:db   # PostgreSQL integration tests
```

Copy `.env.example` to `.env.local` to configure notifications.
