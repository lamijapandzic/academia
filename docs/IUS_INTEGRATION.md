# IUS integration

Academia ships optional, university-specific rules for students of the
International University of Sarajevo (IUS). Students of other universities keep
the general grading features; choosing IUS in **Settings → Academic** (or during
onboarding) turns on the IUS grade scale, GPA/CGPA rules, standing, honour lists
and the course catalog.

> Academia is an independent student tool. It is **not affiliated with, endorsed
> by or an official product of IUS**. Official grades, GPA and honours are those
> on your IUS transcript and E-Campus. When Academia and an official document
> disagree, the official document wins.

## Sources

| Source | What we use | URL | Verified |
| --- | --- | --- | --- |
| IUS Study Rules (May 2024, IUS-SENAT-11-1615/24) | Grading table, special grades, pass mark, GPA/CGPA, repeats, withdrawal, standing, honour lists, extra load | linked from https://www.ius.edu.ba (Regulations) | 2026-11-28 |
| IUS E-Campus public syllabi | Course code, title, ECTS, academic year, semester, cycle, prerequisites, assessment components (name, weight, quantity), weekly topics, learning outcomes, section timetable (type, day, time, room), course lecturer and assistants (name, title, institutional e-mail), office hours, required textbook | https://ecampus.ius.edu.ba/syllabi | 2026-11-28 (crawl date per course in `retrieved_at`) |
| IUS curricula PDFs (first cycle) | Program semester plans for course recommendations | https://www.ius.edu.ba/en/curricula | 2026-11-28 |

Only public pages are used. No login, E-Campus session, API key or private data
is accessed, and authentication is never bypassed. `robots.txt` on E-Campus
requests `Crawl-delay: 10`; the crawler waits at least 10 seconds between
requests and identifies itself as `AcademiaCatalogBot/0.1`.

**Staff data:** so students don't have to type it in, the snapshot keeps what
each public syllabus publishes about the teaching staff in their professional
role: name, academic title, institutional `@ius.edu.ba` e-mail and office
hours. Phone numbers and photos are **not** stored. A unit test enforces exactly
these fields. Staff who want an entry corrected or removed can ask the
repository owner; the next catalog build drops it.

## One-click course setup

Choosing a course in **Courses → Catalog** opens one screen where the student
only picks their **lecture, tutorial and lab section** (each option shows day,
time and room from the syllabus). Pressing *Add* creates, in one step:

| Created | From |
| --- | --- |
| Course with ECTS, section, room, prerequisites, learning outcomes, textbook | syllabus |
| Grading scheme, categories and every assessment (e.g. Quiz 1–3) | assessment components |
| Weekly timetable for the chosen sections (shows in the calendar and attendance) | section timetable |
| Lecturer and assistants with e-mail, office and office hours | lecturer card, office hours |
| Concepts on the Knowledge Map, one per real weekly topic (exam weeks, holidays and reviews skipped) | weekly topics |
| Standard formula sheet for the subject (calculus, statistics, circuits, finance, …) | Academia's own formula packs (`src/lib/universities/formula-packs.ts`) — textbook formulas, not from IUS |

Every item can be switched off before adding, and the grading plan can still be
edited. Overlapping sections and syllabi from earlier years are flagged. 310 of
the 352 current syllabi publish section times; for the rest the timetable is
left empty and the student is told so.

Pasting a syllabus link (Courses → Catalog → Import from E-Campus link) reads the same fields live from the public page, so courses missing from the snapshot get the same one-click setup.

## Grade scale (Study Rules)

| Percent | Letter | Coefficient | B&H local | Passing |
| --- | --- | --- | --- | --- |
| 95–100 | A | 4.0 | 10 (A) | yes |
| 85–94 | A- | 3.7 | 9 (B) | yes |
| 80–84 | B+ | 3.3 | 8 (C) | yes |
| 75–79 | B | 3.0 | 8 (C) | yes |
| 70–74 | B- | 2.7 | 7 (D) | yes |
| 65–69 | C+ | 2.3 | 7 (D) | yes |
| 55–64 | C | 2.0 | 6 (E) | yes |
| 45–54 | E | 1.0 | 5 (F) | no |
| 0–44 | F | 0.0 | 5 (F) | no |

Special grades: **IP** (in progress), **S** (satisfactory), **U**
(unsatisfactory), **W** (withdrawn) are excluded from GPA. **N/A** (not
attended) counts in GPA; its grade-point value (0.0) is an **assumption** — see
below.

Bands are evaluated on the exact result. Decimal results between bands (e.g.
94.6) fall into the lower band (A-) unless a rounding rule is chosen — see
below. No letters beyond the table are invented.

## Calculations

All maths is deterministic and lives in `src/lib/universities/` and
`src/lib/domain/grades.ts`; nothing is computed by AI.

- **Course result** = Σ (category weight × category average). A category's
  weight is *not* multiplied by its quantity: "Quizzes 20 % × 3" means three
  quizzes sharing 20 %.
- **Pending vs zero:** an ungraded assessment is pending and excluded from the
  current average; an explicit 0 counts. Excused/exempt items are removed and
  the remaining weights renormalised.
- **Makeups:** a graded makeup replaces the result of the assessment it makes up
  for (`assessments.replaces_assessment_id`) and carries no weight of its own.
- **GPA** = Σ(coefficient × ECTS) / Σ ECTS over GPA-eligible grades of a
  semester. **CGPA** uses the same formula over all semesters.
- **Repeats** (Art. 31/2): only the latest graded attempt of a course counts in
  CGPA; earlier attempts stay in the semester GPA of their own semester. A later
  W does not erase an earlier grade.
- **Credits:** *registered* (every attempt), *GPA credits* (grades that count),
  *earned* (passing grades only — E and F earn nothing).
- **Grade provenance** is always shown: *Official* (transcript grade you
  entered), *Calculated* (all work graded), *Projected* (course in progress),
  *Hypothetical* (simulator).
- **Standing** by earned ECTS: Freshman 0, Sophomore 48, Junior 108, Senior 168.
- **Honour lists** per semester: Rector's 3.80–4.00, Dean's 3.50–3.79, with
  CGPA ≥ 2.00, ≥ 30 ECTS that semester and no F. When credits or grades are
  missing the status is "Eligibility not yet confirmed".
- **Extra load** (Art. 30): CGPA ≥ 3.70 allows up to 42 ECTS.

## Course catalog

The catalog is a static, versioned snapshot in `public/data/ius/`:

- `catalog.json` — one entry per course code with every retrieved syllabus
  version (academic year, semester, ECTS, components, source URL,
  `retrieved_at`) and a status: **current** (2026/2027 syllabus with weights
  totalling 100 %), **historical** (older year — confirm before use),
  **incomplete** (weights don't total 100 % on the source page),
  **not retrieved** (listed in the index, page not fetched yet).

  Snapshot of 2026-11-29: all 1,747 listed courses (undergraduate and
  graduate) retrieved. Latest syllabus per course: 352 current, 796 historical,
  599 incomplete (450 total under 100 %, 15 over 100 %, 134 list no components).
  Spot checks (e.g. ARCH406 2026/2027 lists only a 40 % final; CS555 lists four
  40 % components) confirm these totals are as published, not parser errors.
  Incomplete and historical plans are never imported without the student's
  confirmation.
- `curricula.json` — validated program semester plans (each semester's ECTS
  checked against the PDF's "Semester Total") plus `unparsed` programs that are
  shown as link-only.

Why static files rather than database tables: the data is public, identical for
every student and versioned by retrieval date, so it needs no RLS and can be
cached by the CDN. A student's enrolled course is a normal row in `courses`
that stores `catalog_code`, `catalog_source_url` and `syllabus_version`; its
grading scheme is copied at import time and is **never overwritten** when the
catalog is refreshed.

Importing always shows a review sheet: the student picks the syllabus version,
can edit components, sees the weight total and must confirm when the version is
historical or incomplete. Syllabus URL import (`/api/catalog/ius/syllabus`)
accepts only `https://ecampus.ius.edu.ba/syllabus/...` URLs and parses the page
structurally (no AI), rate-limited and cached.

### Template checks against the specification

| Course | Specification | Official source (2026-11-28) |
| --- | --- | --- |
| ELIT100 | Final 30, Midterm 30, Project & Presentation 20, Quizzes 20 (×3) | Matches |
| MATH101 | Final 40, Midterm 40, Quizzes/Homework 20 | Matches (2026/2027 Fall: Final 40, Midterm 40, Assignments + Quizzes 20) |
| CULT101 | (as given in the specification) | **Differs:** Final 40, Midterm 20, Research Paper 20, Presentation 10, Participation and discussion 10. The official syllabus is used. |
| ENS101 | — | 2026/2027 Fall: Final 40, Midterm 20, Project 20, Tutorial 10 (×10), Tests 10 (×10) |
| MATH201 | historical | Latest published syllabus is 2025/2026 Spring (Final 40, Midterm 30, Quizzes 30 ×2) → marked historical; import asks for confirmation |

## Assumptions and unresolved questions

The items below are **assumptions, not official IUS policy**. They live in
`IUS_RULES.assumptions` and the app shows each one with an "Assumption — not
confirmed by IUS" label (Academic Progress → Assumptions, the course record
panel, and the dashboard widget whenever an assumed rule affects your numbers).
A unit test fails if an unverified rule is missing from that list.

1. **Rounding.** The Study Rules don't say whether results such as 54.5 are
   rounded before the letter is assigned. Default: exact values. Students can
   pick "half up to a whole point" or "one decimal" per course.
2. **N/A grade-point value — assumption.** The rules say N/A affects the CGPA
   (Art. 37/3) but don't state its value. Academia **assumes 0.0** (like F, no
   credits earned). This is not confirmed by IUS; check your transcript or ask
   Student Affairs.
3. **E and honour lists.** The honour rule disqualifies an F; E is also failing
   (coefficient 1.0). We follow the literal text (only F disqualifies) and note
   the ambiguity in the UI.
4. **GPA rounding at honour boundaries** (e.g. 3.495). We compare the unrounded
   GPA and show a note when it is within 0.005 of a boundary.
5. Some curricula PDFs (Mechanical Engineering, current VACD, SPS, CULT, PSIR,
   IR, HTM, CEIT, TLT, ELT and all double-degree programs) don't parse reliably
   and are offered as links only.

## Refreshing the data

```bash
python3 scripts/ius/fetch_catalog.py index /tmp/ius
python3 scripts/ius/fetch_catalog.py details /tmp/ius --first-cycle
python3 scripts/ius/fetch_catalog.py curricula /tmp/ius /tmp/ius/curricula.json
python3 scripts/ius/fetch_catalog.py build /tmp/ius /tmp/ius/catalog-full.json
python3 scripts/ius/fetch_catalog.py publish /tmp/ius public/data/ius
```

`details` is resumable (skips pages already downloaded) and honours the
10-second crawl delay, so a full crawl (≈1,750 pages) takes about 5½ hours.
`--priority=CODE,CODE` fetches the named courses first. Requires `pdftotext`
(poppler-utils) for curricula. Then run `npm run check`; the snapshot tests
validate the published files.

## Adding another university

Implement `UniversityRules` (`src/lib/universities/types.ts`) in
`src/lib/universities/<id>/rules.ts`, register it in `registry.ts`, add tests
for every band boundary and rule, and optionally publish a catalog under
`public/data/<id>/`. The general academic-record maths is shared.
