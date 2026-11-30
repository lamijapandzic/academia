-- Phase 6: study sessions, focus sessions, notifications, planner settings.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Fall', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Physics');
insert into public.tasks (id, title, course_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Problem set 3', 'aaaaaaaa-0000-4000-8000-0000000000c1');
insert into public.study_sessions (id, course_id, task_id, title, session_date, start_time, end_time, source)
  values ('aaaaaaaa-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'Problem set 3', '2026-12-04', '16:00', '17:30', 'planner');
insert into public.focus_sessions (course_id, task_id, study_session_id, started_at, ended_at, focus_minutes)
  values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000b1', '2026-12-04 16:00+00', '2026-12-04 16:50+00', 45);
insert into public.notifications (kind, title, href, dedupe_key) values ('deadline', 'Problem set 3 is due tomorrow', '/tasks?task=x', 'task:a1:1d');
insert into public.user_preferences (user_id, planner_settings) values ('11111111-1111-4111-8111-111111111111', '{"max_daily_minutes": 180}')
  on conflict (user_id) do update set planner_settings = excluded.planner_settings;

do $$ begin
  begin
    insert into public.study_sessions (title, session_date, start_time, end_time) values ('bad', '2026-12-04', '10:00', '09:00');
    raise exception 'FAIL: session ending before start accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.notifications (kind, title, href, dedupe_key) values ('deadline', 'x', 'https://evil.example', 'k1');
    raise exception 'FAIL: external notification link accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.notifications (kind, title, dedupe_key) values ('deadline', 'dup', 'task:a1:1d');
    raise exception 'FAIL: duplicate notification accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.focus_sessions set focus_minutes = 2000;
    raise exception 'FAIL: impossible focus minutes accepted';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.study_sessions) = 0, 'bob sees sessions';
  assert (select count(*) from public.focus_sessions) = 0, 'bob sees focus';
  assert (select count(*) from public.notifications) = 0, 'bob sees notifications';
  begin
    insert into public.study_sessions (task_id, title, session_date, start_time, end_time) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'steal', '2026-12-04', '09:00', '10:00');
    raise exception 'FAIL: session linked to another user''s task';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.focus_sessions (study_session_id, started_at, ended_at, focus_minutes) values ('aaaaaaaa-0000-4000-8000-0000000000b1', now(), now(), 1);
    raise exception 'FAIL: focus linked to another user''s session';
  exception when foreign_key_violation then null;
  end;
end $$;

reset role;
delete from public.tasks where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
do $$ begin
  assert (select task_id from public.study_sessions where id = 'aaaaaaaa-0000-4000-8000-0000000000b1') is null, 'session not unlinked from task';
end $$;
delete from public.study_sessions where id = 'aaaaaaaa-0000-4000-8000-0000000000b1';
do $$ begin
  assert (select study_session_id from public.focus_sessions limit 1) is null, 'focus not unlinked from session';
end $$;
delete from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
do $$ begin
  assert (select count(*) from public.focus_sessions where course_id is null) = 1, 'focus history must survive course deletion';
end $$;
select 'Phase 6 RLS tests passed' as result;
rollback;
