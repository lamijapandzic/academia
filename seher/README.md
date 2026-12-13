# Seher

A mobile-first Islamic companion (PWA) for Bosnia and Herzegovina and Türkiye:
prayer times, Hijri calendar, blessed nights and important dates, in Bosnian
(default) and Turkish.

Read [`docs/PLAN.md`](docs/PLAN.md) for the naming study, brand, architecture,
database design, platform limits and phase plan.

## What works today (Phase 1)

- Onboarding: language, city (geolocation → nearest supported city, or search), optional name.
- Home: greeting, Gregorian + Hijri date, city, live next-prayer countdown, today's times, next events, quick access.
- Vaktija: daily view with day navigation, monthly timetable, 40 cities (20 BiH, 20 TR), DST-correct.
- Calendar: month grid with Hijri days, white days and Monday/Thursday markers; Hijri-year view; upcoming list;
  event pages with significance, graded evidence with references, worship, fasting rules and duas.
- Language switch (bs/tr), light/dark/system theme, installable PWA with offline shell.

## What is deliberately labelled, not faked

- **Prayer times are calculated estimates** (MWL 18°/17°), shown as such everywhere. Official IZ BiH and Diyanet
  timetables are not connected yet.
- **Hijri dates are Umm al-Qura estimates.** No date is shown as confirmed until a reviewer records the
  official announcement (`VERIFIED_DATES`, empty).
- **Religious texts are "awaiting verification".** They cite primary sources, but no qualified reviewer
  has approved them yet; the UI says so.
- **Notifications are not available yet** (Phase 2: server-side Web Push). The UI says so.

## Commands

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # typecheck + unit tests
npm run build && npm start
```
