# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] — 2026-11-28 — Phase 1: Foundation

### Added
- Next.js 16 project (App Router, Cache Components, Turbopack), strict TypeScript, Tailwind v4 design tokens, light/dark themes, six accent colours, compact/comfortable density.
- Brand: arch-and-bar symbol, Instrument Serif wordmark, app icons and web app manifest.
- Landing page and privacy summary.
- Supabase migration: `profiles`, `user_preferences`, `academic_years`, `semesters`, `courses`, `instructors`, `course_schedules`, private `avatars` bucket; RLS, composite ownership foreign keys, constraints, triggers.
- Authentication: email/password, Google OAuth, email verification, password reset, session refresh via `proxy.ts`, sign-out, account deletion (`DELETE /api/account`), JSON export.
- Repository layer with Supabase and browser-local implementations; clearly labelled demo workspace.
- Five-step onboarding with dashboard personalisation.
- Application shell: customisable sidebar (reorder/hide/pin), semester and workspace switchers, quick create, command palette, keyboard shortcuts, notification panel, theme switcher, mobile bottom navigation and drawer, tablet rail.
- Dashboard widgets: today's focus, getting started, today's timetable, next class, semester progress, courses (with pinning), weekly class load, credit load; drag-and-drop customisation.
- Semester and academic-year management, archive.
- Course workspace: overview (objectives, textbooks, prerequisites), weekly schedule with overlap detection, instructors.
- Settings: profile and avatar, academic/region, study preferences, appearance, navigation, data & privacy, account.
- Tests: Vitest unit tests, PostgreSQL RLS tests, Playwright smoke tests and axe accessibility tests (desktop + mobile).

### Fixed (during development)
- Prefetched "Explore the demo" links switched the browser into the demo workspace; `/local` links are now plain anchors and the route ignores prefetches (regression test added).
- Secondary text colours raised to meet WCAG AA contrast on all surfaces.
