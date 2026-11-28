-- Phase 2 authorisation tests: every assertion raises on failure.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

-- ---- Alice builds a course with grades, tasks, events, attendance, goals --
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'W', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Mechanics');
insert into public.course_schedules (id, course_id, weekday, start_time, end_time)
  values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 1, '09:00', '10:00');
insert into public.grading_schemes (course_id, scale) values ('aaaaaaaa-0000-4000-8000-0000000000c1', '[{"min_percent": 50, "label": "P", "points": 1}]');
insert into public.assessment_categories (id, course_id, name, weight) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Exams', 100);
insert into public.assessments (id, course_id, category_id, name, max_points, earned_points, status)
  values ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'Midterm', 100, 70, 'graded');
insert into public.grade_scenarios (course_id, name, overrides) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'Plan', '{"x": 80}');
insert into public.tasks (id, course_id, assessment_id, title) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000f1', 'Revise'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', null, null, 'Inbox item');
insert into public.subtasks (task_id, title) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Chapter 1');
insert into public.task_dependencies (task_id, depends_on_task_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a2');
insert into public.calendar_events (course_id, title, start_date, end_date, start_time, end_time, recurrence)
  values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'Study', '2026-11-30', '2026-11-30', '10:00', '11:00', '{"freq": "weekly", "interval": 1}');
insert into public.attendance_policies (course_id, min_percent, tracked_kinds) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 80, '{lecture}');
insert into public.attendance_records (course_id, schedule_id, session_date, status)
  values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000d1', '2026-10-05', 'present');
insert into public.academic_goals (type, title, course_id, target_value) values ('target_course_grade', 'Get a B', 'aaaaaaaa-0000-4000-8000-0000000000c1', 75);

-- Constraints.
do $$ begin
  begin
    insert into public.assessments (course_id, category_id, name, status) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'No points', 'graded');
    raise exception 'FAIL: graded assessment without points accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.tasks (title, submission_url) values ('Bad link', 'javascript:alert(1)');
    raise exception 'FAIL: non-http submission URL accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.task_dependencies (task_id, depends_on_task_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1');
    raise exception 'FAIL: self dependency accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.calendar_events (title, start_date, end_date, start_time, end_time) values ('Backwards', '2026-11-30', '2026-11-30', '11:00', '10:00');
    raise exception 'FAIL: event ending before it starts accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.calendar_events (title, start_date, end_date, all_day, recurrence) values ('Yearly', '2026-11-30', '2026-11-30', true, '{"freq": "yearly"}');
    raise exception 'FAIL: unsupported recurrence accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.attendance_records (course_id, schedule_id, session_date, status)
      values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000d1', '2026-10-05', 'absent');
    raise exception 'FAIL: duplicate attendance record accepted';
  exception when unique_violation then null;
  end;
end $$;

-- ---- Bob sees and can touch nothing of Alice's ---------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

do $$
declare
  t text;
  n int;
begin
  foreach t in array array['grading_schemes', 'assessment_categories', 'assessments', 'grade_scenarios', 'tasks', 'subtasks',
                           'task_dependencies', 'calendar_events', 'attendance_policies', 'attendance_records', 'academic_goals'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FAIL: bob can read % rows of %', n, t; end if;
  end loop;
end $$;

update public.assessments set earned_points = 100;
delete from public.tasks;
delete from public.calendar_events;

-- Bob cannot attach his rows to Alice's parents.
insert into public.semesters (id, name, start_date, end_date) values ('bbbbbbbb-0000-4000-8000-000000000001', 'B', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('bbbbbbbb-0000-4000-8000-0000000000c1', 'bbbbbbbb-0000-4000-8000-000000000001', 'Bob course');
do $$ begin
  begin
    insert into public.assessments (course_id, category_id, name) values ('bbbbbbbb-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'Steal');
    raise exception 'FAIL: used another user''s category';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.tasks (title, course_id) values ('Steal', 'aaaaaaaa-0000-4000-8000-0000000000c1');
    raise exception 'FAIL: task on another user''s course';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.tasks (id, title) values ('bbbbbbbb-0000-4000-8000-0000000000a1', 'Mine');
    insert into public.task_dependencies (task_id, depends_on_task_id) values ('bbbbbbbb-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a2');
    raise exception 'FAIL: depended on another user''s task';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.attendance_records (course_id, schedule_id, session_date, status)
      values ('bbbbbbbb-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000d1', '2026-10-12', 'present');
    raise exception 'FAIL: attendance on another user''s session';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.academic_goals (type, title, semester_id) values ('target_gpa', 'Steal', 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FAIL: goal on another user''s semester';
  exception when foreign_key_violation then null;
  end;
end $$;

-- ---- Superuser checks: Bob changed nothing; cascades behave ---------------
reset role;
do $$ begin
  assert (select earned_points from public.assessments where id = 'aaaaaaaa-0000-4000-8000-0000000000f1') = 70, 'bob modified a grade';
  assert (select count(*) from public.tasks where user_id = '11111111-1111-4111-8111-111111111111') = 2, 'bob deleted tasks';
  assert (select count(*) from public.calendar_events) = 1, 'bob deleted events';
end $$;

-- Deleting an assessment unlinks tasks instead of deleting them.
delete from public.assessments where id = 'aaaaaaaa-0000-4000-8000-0000000000f1';
do $$ begin
  assert (select assessment_id from public.tasks where id = 'aaaaaaaa-0000-4000-8000-0000000000a1') is null, 'task not unlinked from assessment';
end $$;

-- Deleting a session keeps attendance history.
delete from public.course_schedules where id = 'aaaaaaaa-0000-4000-8000-0000000000d1';
do $$ begin
  assert (select count(*) from public.attendance_records where schedule_id is null) = 1, 'attendance not preserved';
end $$;

-- Deleting the course: grades/events/attendance cascade; tasks and goals survive, unlinked.
delete from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
do $$ begin
  assert (select count(*) from public.grading_schemes) = 0, 'scheme not cascaded';
  assert (select count(*) from public.assessment_categories) = 0, 'categories not cascaded';
  assert (select count(*) from public.grade_scenarios) = 0, 'scenarios not cascaded';
  assert (select count(*) from public.calendar_events) = 0, 'events not cascaded';
  assert (select count(*) from public.attendance_records) = 0, 'attendance not cascaded';
  assert (select count(*) from public.tasks where user_id = '11111111-1111-4111-8111-111111111111' and course_id is null) = 2, 'tasks not unlinked';
  assert (select course_id from public.academic_goals limit 1) is null, 'goal not unlinked';
end $$;

-- Deleting the user removes everything.
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
do $$ begin
  assert (select count(*) from public.tasks where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'tasks remain after account deletion';
  assert (select count(*) from public.academic_goals) = 0, 'goals remain after account deletion';
end $$;

select 'Phase 2 RLS tests passed' as result;
rollback;
