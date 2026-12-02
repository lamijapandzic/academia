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

- [x] Document uploads (drag and drop, multiple files, 25 MB — raised to 100 MB in Phase 7 for lecture recordings), library with course/type filters, processing states (uploading → processing → ready / failed), private storage with signed URLs; IndexedDB storage in local workspaces
- [x] Browser-side text extraction (PDF text layer, text/Markdown) for search inside documents; scanned PDFs flagged as not searchable
- [x] Rich-text notes (Tiptap): toolbar, slash commands, seven templates, KaTeX inline and block equations, tables, to-do lists, `[[links]]` with backlinks and one-click creation of missing notes, autosave, version history with line diff and restore, Markdown export, print to PDF, tags, pin, archive
- [x] Global keyword search in the command palette across notes, documents and formulas (diacritic-insensitive, snippets with highlights)
- [x] Formula library with live KaTeX preview, variable tables (symbols suggested from the LaTeX), units, worked examples, tags, favourites
- [x] Document viewer: PDF (lazy page rendering, zoom, page navigation), images, text; download for Word/PowerPoint
- [x] Course workspace tabs: Notes, Materials, Formulas
- [ ] Carried forward: OCR for scanned PDFs and semantic search (Phase 4), PDF annotations/highlights (Phase 4 Study Studio), real-time collaboration (Phase 7)

## Phase 4 — AI integration ✅

- [x] AI service layer: server-only Anthropic client (Claude Opus 5.5, server-side refusal fallbacks), structured outputs re-validated with Zod, SSE streaming, sign-in requirement and per-user rate limits, prompt-injection defences, usage log, on/off switch
- [x] Smart Syllabus Import (PDF, image or pasted text) with editable review, weight/duplicate/overlap checks, confirmation, and creation of course, grading scheme, assessments, timetable, instructors and a topics note (rolled back on failure)
- [x] Document chunking (page-aware), BM25 retrieval, verified citations that jump to PDF pages
- [x] Course AI Tutor with Hint Mode and saved conversations
- [x] AI Study Studio (document viewer + grounded assistant)
- [x] Timetable import from screenshots, PDFs or text with course matching and conflict warnings (ICS import already works without AI)
- [ ] Not done: embedding-based semantic search (needs an embedding provider; Anthropic has none), OCR of scanned PDFs for search, spreadsheet timetable import

## Phase 5 — Intelligent learning ✅

- [x] Flashcards: decks with desired retention and new-card limits, FSRS-5 scheduling (pure, deterministic, tested), learning/relearning steps, keyboard review with interval previews and undo, review log, suspend/reset, cloze deletions (one card per deletion, hints), reverse cards, Anki plain-text and CSV import/export, AI generation from notes
- [x] Practice Center: six question types (single/multiple choice, true/false, numeric with absolute/relative tolerance and units, short answer, open answer), deterministic grading with partial credit, practice mode with instant feedback, timed mock exams with reproducible shuffling and auto-submit, results by concept, self-assessment and labelled AI estimates for open answers, AI question generation with answer-key validation
- [x] Mistake Journal: categories, topics/concepts, corrections and prevention notes, resolve/reopen, logging straight from practice results, recurring-pattern detection
- [x] Knowledge Map: concepts and prerequisites per course with cycle prevention, layered layout, evidence-based mastery (practice with recency weighting, FSRS recall, open mistakes) with an explanation, "ready to learn next"
- [ ] Not done: FSRS parameter optimisation from the student's own review history (defaults are used), image occlusion cards, drag-and-drop map editing (the map is a layered layout instead of React Flow)

## Phase 6 — Productivity and intelligence ✅

- [x] Smart Study Planner: deterministic constraint scheduler (study window, daily maximum, block length and breaks, rest days, busy times from classes/events/planned blocks, earliest deadline first, spacing for exam prep, unmet work reported), proposal review with per-block opt-out before anything is added, optional AI review of a proposal (advice only), manual blocks, done/skip, study blocks in the calendar
- [x] Focus Room: pomodoro (25/5, long break every fourth), 90-minute deep work and stopwatch; pause, interruptions, notes; survives reloads; focused time saved automatically and linked to the planned block
- [x] Exam Center: countdowns, explained readiness estimate (preparation time, concept mastery, latest practice) with concrete advice, day-by-day revision plan ending in a mock exam
- [x] Analytics (Recharts): study time per day and per course, course results vs. pass marks, flashcard reviews, practice scores; key figures (streak, on-time tasks, recall rate); every chart has a table view
- [x] Notifications: derived from deadlines, exams, due reviews, attendance limits and today's plan, de-duplicated, read/unread, optional browser notifications while the app is open, configurable lead times
- [x] Daily briefing on the dashboard from computed facts, optionally written up by AI (facts shown alongside)
- [ ] Not done: email or push digests (no mail/push service), calendar-provider sync of study blocks (Phase 7 integrations)

## Phase 7 — Extended ecosystem ✅

- [x] Academic Writing Assistant: writing projects linked to a draft note, word target and words-per-day pace, sentence length and reading ease, `[@key]` citation check, optional AI feedback (advice only, never rewrites the draft)
- [x] Reference manager: APA 7, MLA 9, Chicago (author-date), Harvard and IEEE formatting (deterministic, tested), BibTeX import/export, bibliography inserted into the draft
- [x] Lecture Companion: in-browser recording (MediaRecorder) with time-stamped markers, optional live transcript where the browser supports speech recognition (labelled as automatic), recording saved to the private library, note created with the moments, seek-to-marker playback, optional AI summary
- [x] Opportunities board (scholarships, internships, exchange…) with status columns, deadlines and requirement checklists
- [x] Portfolio with per-item visibility and an opt-in public page at `/p/<slug>` (accounts only; anonymous readers see only rows marked public, enforced by RLS)
- [x] Student finance: income/expenses per currency, monthly summaries, category budgets with near/over warnings, CSV export
- [x] Study groups (accounts only): create, join by invite code, members, posts; membership enforced by RLS and security-definer functions
- [x] Integrations: Canvas and Moodle assignment import and one-time calendar feed (ICS URL) import, through a server fetch that allows HTTPS to public addresses only (checked at connect time), no redirects, 10 s timeout, size cap; tokens are used once and never stored
- [ ] Not done: Google Calendar / Outlook / Drive / OneDrive sync (needs OAuth apps registered by the operator — shown as "Not configured"), real-time collaborative editing, shared notes/decks inside groups

## After 1.0 ✅

- [x] IUS one-click course setup (1.1): sections, staff, topics, formulas and textbook from the syllabus
- [x] Syllabus link import fills sections, staff, office hours and textbook too (1.2)
- [x] Restore from an export, including moving a browser-only workspace into an account (1.2)
- [x] Calendar feed subscriptions (ICS/webcal) refreshed every 6 hours while the calendar is open (1.2)
- [x] Dashboard, course tabs, calendar views and the course setup sheet in Bosnian and Turkish; dates in the interface language (1.2)

## Phase 8 — Production readiness ✅

- [x] Security review ([SECURITY](SECURITY.md)): Content Security Policy and hardened headers (microphone allowed for this origin only, so lecture recording works), cross-site request rejection and bounded rate limits on every API route, account deletion now also removes documents and recordings from storage
- [x] Append-only audit log (`audit_logs`) written by database triggers (portfolio visibility, groups, AI consent) and allow-listed app events (sign-in, password change, export/import), visible in Settings → Account → Security activity; RLS tests
- [x] Interface languages English, Bosnian and Turkish for navigation, menus, command palette, page titles and settings, with English fallback ([I18N](I18N.md))
- [x] Accessibility: axe (WCAG 2.2 AA) suite extended to every Phase 7–8 page; keyboard-reachable controls; `<html lang>` follows the interface language
- [x] Performance budgets per page enforced by `npm run budget` and CI; KaTeX made lazy (−70 KB gzipped on every page) ([PERFORMANCE](PERFORMANCE.md))
- [x] Offline support: service worker caches build assets and visited pages, offline fallback page, offline notice for account workspaces, page cache cleared on sign-out; browser-only workspaces work fully offline
- [x] Deployment hardening and docs ([DEPLOYMENT](DEPLOYMENT.md)); CI workflow running typecheck, lint, unit, build, budget, e2e/axe and database tests
- [ ] Not done: translation of the remaining module screens (forms, dialogs, messages), nonce-based CSP (incompatible with prerendering today), distributed rate limiting (use the platform firewall), offline editing with sync for account workspaces
