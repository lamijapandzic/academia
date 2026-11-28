# Product specification

## Vision

Academia is an all-in-one **student operating system**: the workspace a university student opens every morning to know what matters today, understand difficult material, and improve steadily over a degree. It should feel like a premium, thoughtfully designed product — not a CRUD dashboard or a chatbot with extras.

**Philosophy:** Organize. Understand. Learn. Improve. Every feature must reduce academic stress, improve learning efficiency, organise information, or help a student reach a goal.

## The learning loop (core differentiator)

1. Import a syllabus → 2. Academia extracts structure → 3. the student confirms → 4. courses, grading, deadlines and topics are configured → 5. learning materials are uploaded → 6. AI organises and explains them → 7. the student studies, reviews and practises → 8. knowledge gaps and recurring mistakes are identified → 9. the knowledge map updates from evidence → 10. the planner schedules targeted revision → 11. the student improves → 12. analytics show progress.

All modules share one academic data model so each step feeds the next.

## Users

University students across systems (ECTS, GPA, percentage, letter grades), initially English, Bosnian and Turkish speakers, studying on laptops, tablets and phones.

## Product principles

- **Honest.** Never invent academic information, testimonials, statistics or citations. Every visible control works or is labelled unavailable. Estimates (mastery, readiness, AI-graded answers) are labelled as estimates.
- **Deterministic where it matters.** Grades, GPA, required scores and scheduling constraints use tested arithmetic, never AI.
- **Confirm before changing.** AI proposes; the student approves. Important calendar items are never changed silently.
- **Private by default.** Owner-only data, opt-in sharing, clear disclosure of anything sent to AI providers, export and deletion at any time.
- **Calm, not addictive.** No manipulative streaks or guilt-inducing messages.
- **Works without AI.** Core academic management stays functional if AI is unavailable.

## Modules

| Area | Modules |
| --- | --- |
| Workspace | Overview (command center), My Courses, Calendar, Tasks, Grades |
| Learning | Study Studio, Notes, Flashcards, Practice Center, Knowledge Map, Mistake Journal, Formula Library |
| Productivity | Study Planner, Focus Room, Goals, Attendance |
| Insights | Analytics, Exam Center, Academic Progress |
| Personal | Portfolio, Opportunities, Archive, Settings |
| Cross-cutting | Command palette, global search, notifications, personal AI assistant, document library, integrations, multilingual support |

Detailed requirements per module follow the original brief and are tracked phase by phase in [ROADMAP](ROADMAP.md).

## Phase 1 scope (implemented)

- Landing page with honest positioning and a code-rendered preview.
- Accounts (email/password, Google), verification, reset, deletion, export.
- Onboarding: profile, region/grading, study preferences, first semester, first courses; skippable; personalises the dashboard.
- Shell: customisable sidebar, semester switcher, command palette, quick create, shortcuts, responsive layouts.
- Dashboard: today's focus (deterministic summary), timetable, next class, semester progress, courses, weekly load, credits, getting started; reorder/hide/resize/density.
- Semesters and academic years; courses with schedules and instructors; archive.
- Local and demo modes for use without an account.

## Phase 2 scope (implemented)

- Grade Intelligence and the What-if Simulator (see the roadmap for the full list), with all arithmetic deterministic and unit-tested.
- Calendar with five views, derived academic items, recurrence, conflicts and ICS import/export.
- Tasks with quick capture, views, Kanban, subtasks, templates, dependencies and recurrence.
- Attendance with course-specific policies; goals measured from real data.
- Dashboard and Today's focus grounded in grades, exams, deadlines and attendance — still without AI.

## Non-goals (for now)

- Scraping university systems or bypassing authentication.
- Authoritative plagiarism detection.
- Executing user code on the application server (any future execution runs in an isolated sandbox).
- Bank integrations for the finance module.
