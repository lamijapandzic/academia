-- Academia · University-specific academic records (first adapter: IUS)
--
-- Public university catalog data (courses, syllabus versions, curricula,
-- grading rules) is versioned in the repository as immutable snapshots and
-- served statically — it is not user data. This migration adds only the
-- student-side fields that link a student's own records to that catalog.

-- Student's university context (optional — Academia works without one).
alter table public.profiles
  add column university_id text check (char_length(university_id) <= 32),
  add column program_code text check (char_length(program_code) <= 64),
  add column curriculum_ref text check (char_length(curriculum_ref) <= 200),
  add column enrollment_year smallint check (enrollment_year between 1990 and 2100),
  add column degree_track text not null default 'standard' check (degree_track in ('standard', 'double_degree'));

-- Course ↔ catalog link and the student's enrolment record for the course.
alter table public.courses
  add column catalog_university text check (char_length(catalog_university) <= 32),
  add column catalog_code text check (char_length(catalog_code) <= 32),
  add column catalog_source_url text check (char_length(catalog_source_url) <= 500 and catalog_source_url ~* '^https://'),
  -- e.g. "2026-2027 Fall · retrieved 2026-11-28"; the grading scheme copied at import never changes silently.
  add column syllabus_version text check (char_length(syllabus_version) <= 120),
  add column section text check (char_length(section) <= 40),
  add column enrollment_status text not null default 'in_progress' check (enrollment_status in ('in_progress', 'completed', 'withdrawn')),
  -- Grade as recorded on the official transcript (letter or special code such as IP, S, U, W, N/A).
  add column official_grade text check (char_length(official_grade) <= 8);

create index courses_catalog_idx on public.courses (user_id, catalog_university, catalog_code) where catalog_code is not null;

-- Rounding rule applied to the course result before the letter grade is chosen.
alter table public.grading_schemes
  add column university_id text check (char_length(university_id) <= 32),
  add column rounding text not null default 'none' check (rounding in ('none', 'half_up_integer', 'half_up_one_decimal'));

-- Makeup exams replace the result of the assessment they make up for.
alter table public.assessments
  add column replaces_assessment_id uuid,
  add constraint assessments_makeup_not_self check (replaces_assessment_id is null or replaces_assessment_id <> id),
  add constraint assessments_replaces_fk foreign key (replaces_assessment_id, user_id)
    references public.assessments (id, user_id) on delete set null (replaces_assessment_id);
