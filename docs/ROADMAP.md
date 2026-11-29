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

## Phase 2 — Academic management ✅

- [x] Grade Intelligence: weighted and points-based schemes, categories, letter/GPA/ECTS/10-point/Turkish scale presets and custom scales, drop-lowest, bonus categories, excused work, minimum-score rules, pass/fail courses, manual final results
- [x] Exact calculations: banked points vs. average of graded work, remaining weight, min/max possible, required average for any target, solve-for-one-assessment, semester/cumulative credit-weighted GPA, GPA forecast
- [x] Grade Simulator: sliders, best/worst/current-average cases, projection chart, required averages for every grade band, saved scenarios with side-by-side comparison
- [x] Grade optimisation: remaining work ranked by minimum rules, weight and due date, with the arithmetic explained
- [x] Calendar: day, week, month, agenda and semester views; classes, assessments and tasks merged with custom events; daily/weekly/monthly recurrence with skipped dates; drag to reschedule; conflict detection; filters and search; ICS export; ICS import with review; time-zone aware
- [x] Tasks: quick capture with `!priority #tag date` syntax, inbox, today/upcoming/overdue views, list grouped by date/course/priority/status, Kanban board with drag and drop, subtasks, step templates, dependencies with cycle prevention, recurrence, submission links, progress
- [x] Attendance: per-course policies (minimum rate and/or max absences, session types, late-as-absent), quick marking, rates, remaining absences, warnings, session history
- [x] Goals: GPA, course grade, credits and task completion measured automatically; milestones; manual tracking; history
- [x] Dashboard: deadlines, upcoming exams with required scores, grades; Today's focus extended with exams, deadlines, overdue work and attendance warnings
- [ ] Carried forward: Google Calendar / Outlook sync (Phase 7, authorised APIs), timetable import from PDF/images (Phase 4, AI-assisted), reminders and notifications (Phase 6), AI task breakdown (Phase 4), separate timetable versions per academic week

## Phase 3 — Knowledge workspace ✅

- [x] Document uploads (drag and drop, multiple files, 25 MB), library with course/type filters, processing states (uploading → processing → ready / failed), private storage with signed URLs; IndexedDB storage in local workspaces
- [x] Browser-side text extraction (PDF text layer, text/Markdown) for search inside documents; scanned PDFs flagged as not searchable
- [x] Rich-text notes (Tiptap): toolbar, slash commands, seven templates, KaTeX inline and block equations, tables, to-do lists, `[[links]]` with backlinks and one-click creation of missing notes, autosave, version history with line diff and restore, Markdown export, print to PDF, tags, pin, archive
- [x] Global keyword search in the command palette across notes, documents and formulas (diacritic-insensitive, snippets with highlights)
- [x] Formula library with live KaTeX preview, variable tables (symbols suggested from the LaTeX), units, worked examples, tags, favourites
- [x] Document viewer: PDF (lazy page rendering, zoom, page navigation), images, text; download for Word/PowerPoint
- [x] Course workspace tabs: Notes, Materials, Formulas
- [ ] Carried forward: OCR for scanned PDFs and semantic search (Phase 4), PDF annotations/highlights (Phase 4 Study Studio), real-time collaboration (Phase 7)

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
