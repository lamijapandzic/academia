-- University integration: new columns keep ownership guarantees.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
update public.profiles set university_id = 'ius', program_code = 'CSE', enrollment_year = 2025, degree_track = 'standard';
insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Fall 2026', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name, catalog_university, catalog_code, catalog_source_url, syllabus_version, enrollment_status, official_grade)
  values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Calculus I', 'ius', 'MATH101',
          'https://ecampus.ius.edu.ba/syllabus/math101-calculus-i', '2026-2027 Fall', 'completed', 'B+');
insert into public.grading_schemes (course_id, university_id, rounding) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'ius', 'none');
insert into public.assessment_categories (id, course_id, name, weight) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Final', 40);
insert into public.assessments (id, course_id, category_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'Final exam');
insert into public.assessments (id, course_id, category_id, name, replaces_assessment_id)
  values ('aaaaaaaa-0000-4000-8000-0000000000f2', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'Makeup', 'aaaaaaaa-0000-4000-8000-0000000000f1');

do $$ begin
  begin
    update public.courses set catalog_source_url = 'javascript:alert(1)';
    raise exception 'FAIL: non-https catalog URL accepted';
  exception when check_violation then null;
  end;
  begin
    update public.courses set enrollment_status = 'expelled';
    raise exception 'FAIL: invalid enrollment status accepted';
  exception when check_violation then null;
  end;
  begin
    update public.grading_schemes set rounding = 'banker';
    raise exception 'FAIL: invalid rounding accepted';
  exception when check_violation then null;
  end;
  begin
    update public.assessments set replaces_assessment_id = id where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
    raise exception 'FAIL: assessment replacing itself accepted';
  exception when check_violation then null;
  end;
end $$;

-- Bob cannot see Alice's university context or point a makeup at her exam.
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.profiles where university_id is not null) = 0, 'bob sees alice university profile';
  assert (select count(*) from public.courses) = 0, 'bob sees alice courses';
end $$;
insert into public.semesters (id, name, start_date, end_date) values ('bbbbbbbb-0000-4000-8000-000000000001', 'B', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('bbbbbbbb-0000-4000-8000-0000000000c1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Mine');
insert into public.assessment_categories (id, course_id, name, weight) values ('bbbbbbbb-0000-4000-8000-0000000000e1', 'bbbbbbbb-0000-4000-8000-0000000000c1', 'X', 100);
do $$ begin
  begin
    insert into public.assessments (course_id, category_id, name, replaces_assessment_id)
      values ('bbbbbbbb-0000-4000-8000-0000000000c1', 'bbbbbbbb-0000-4000-8000-0000000000e1', 'Steal', 'aaaaaaaa-0000-4000-8000-0000000000f1');
    raise exception 'FAIL: makeup linked to another user''s assessment';
  exception when foreign_key_violation then null;
  end;
end $$;

reset role;
-- Deleting the original exam keeps the makeup but unlinks it.
delete from public.assessments where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
do $$ begin
  assert (select replaces_assessment_id from public.assessments where id = 'aaaaaaaa-0000-4000-8000-0000000000f2') is null, 'makeup not unlinked';
end $$;
select 'University integration RLS tests passed' as result;
rollback;
