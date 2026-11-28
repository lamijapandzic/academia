# Roadmap

Each phase ships a usable, stable product. Status reflects the code in this repository.

## Phase 1 — Foundation and design system ✅

- [x] Next.js 16 / TypeScript strict / Tailwind v4 project, lint, unit + e2e + a11y + RLS test harnesses
- [x] Design system tokens, typography, primitives, light and dark themes, accent colours, density
- [x] Supabase schema with RLS: profiles, preferences, academic years, semesters, courses, instructors, schedules, avatar storage
- [x] Authentication: email/password, Google OAuth, verification, password reset, sign-out, account deletion, data export
- [x] Local and clearly labelled demo workspaces (no Supabase required)
- [x] Multi-step onboarding with dashboard personalisation
- [x] Application shell: customisable sidebar, semester and workspace switchers, quick create, command palette, shortcuts, notifications panel, mobile bottom nav and drawer, tablet rail
- [x] Dashboard with reorderable, hideable, resizable widgets
- [x] Semester and course management, course workspace (overview, schedule, people)
- [x] Landing page, privacy summary, PWA manifest
- [ ] Interface localisation (English / Bosnian / Turkish) — moved to Phase 8 with an i18n framework; preferences are already stored

## Phase 2 — Academic management

- [ ] Grade Intelligence: grading schemes, categories, weighted/points/letter/ECTS/GPA, dropped and bonus assessments, minimum-exam rules
- [ ] Grade Simulator: what-if sliders, required-score solver, best/worst case, scenario comparison, GPA forecast (deterministic, tested)
- [ ] Calendar: day/week/month/agenda/semester views, recurring events, conflicts, ICS import/export, time zones
- [ ] Tasks and assignments: list/Kanban/today/upcoming/overdue, subtasks, dependencies, quick-capture inbox
- [ ] Attendance with course-specific policies and warnings
- [ ] Academic goals with milestones

## Phase 3 — Knowledge workspace

- [ ] Document uploads, library, processing states, signed URLs
- [ ] Rich-text notes (Tiptap): slash commands, templates, KaTeX, backlinks, version history, export
- [ ] Global keyword search
- [ ] Formula library
- [ ] Document viewer

## Phase 4 — AI integration

- [ ] AI service layer (provider abstraction, structured outputs, streaming, usage limits, prompt-injection defences)
- [ ] Smart Syllabus Import with review-and-confirm and conflict detection
- [ ] Document chunking, embeddings (pgvector), semantic search, citations
- [ ] Course AI Tutor with Hint Mode
- [ ] AI Study Studio
- [ ] Timetable import from PDF/image/ICS/spreadsheet

## Phase 5 — Intelligent learning

- [ ] Flashcards with FSRS, cloze, reverse, Anki/CSV import-export
- [ ] Practice Center and mock exams (deterministic grading + labelled AI estimates)
- [ ] Mistake Journal with pattern detection
- [ ] Knowledge Map (React Flow) with evidence-based mastery estimates

## Phase 6 — Productivity and intelligence

- [ ] Smart Study Planner (constraint scheduling + AI recommendations, approval before changes)
- [ ] Focus Room
- [ ] Exam Center with explained readiness estimates
- [ ] Analytics (Recharts) and reports
- [ ] AI Daily Briefing grounded in user data; notifications and digests

## Phase 7 — Extended ecosystem

- [ ] Academic Writing Assistant and reference manager
- [ ] Lecture Companion
- [ ] Opportunities, Portfolio, Student finance
- [ ] Authorised integrations (Google/Microsoft calendars, Drive, Canvas, Moodle)
- [ ] Collaboration and study groups

## Phase 8 — Production readiness

- [ ] Security audit, Content Security Policy, rate limiting, audit logs
- [ ] i18n (en/bs/tr), accessibility review, performance budgets
- [ ] Offline support / service worker
- [ ] Deployment hardening and technical documentation
