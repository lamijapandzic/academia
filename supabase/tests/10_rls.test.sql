-- Authorization tests: every assertion raises on failure.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test', '{"full_name": "Alice"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test', '{}');

-- The signup trigger created profile + preferences rows.
do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles not created by trigger';
  assert (select full_name from public.profiles where id = '11111111-1111-4111-8111-111111111111') = 'Alice', 'name not copied';
  assert (select count(*) from public.user_preferences) = 2, 'preferences not created by trigger';
end $$;

-- ---- Act as Alice --------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

insert into public.semesters (id, name, start_date, end_date)
values ('aaaaaaaa-0000-4000-8000-000000000001', 'Winter 2026/27', '2026-10-01', '2027-02-15');
insert into public.courses (id, semester_id, name, credits)
values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Mechanics', 6);
insert into public.course_schedules (course_id, weekday, start_time, end_time)
values ('aaaaaaaa-0000-4000-8000-0000000000c1', 1, '09:00', '10:30');
insert into public.instructors (course_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'Prof. X');
update public.user_preferences set current_semester_id = 'aaaaaaaa-0000-4000-8000-000000000001';

do $$ begin
  assert (select user_id from public.semesters limit 1) = '11111111-1111-4111-8111-111111111111', 'user_id default not applied';
  assert (select count(*) from public.profiles) = 1, 'alice can see other profiles';
end $$;

-- Alice cannot create rows owned by Bob.
do $$ begin
  begin
    insert into public.semesters (user_id, name, start_date, end_date)
    values ('22222222-2222-4222-8222-222222222222', 'Spoof', '2026-10-01', '2027-01-01');
    raise exception 'FAIL: spoofed user_id insert succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Check constraints.
do $$ begin
  begin
    insert into public.semesters (name, start_date, end_date) values ('Backwards', '2027-01-01', '2026-01-01');
    raise exception 'FAIL: end before start accepted';
  exception when check_violation then null;
  end;
end $$;

-- Storage: own folder allowed, other folder denied.
insert into storage.objects (bucket_id, name) values ('avatars', '11111111-1111-4111-8111-111111111111/a.png');
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('avatars', '22222222-2222-4222-8222-222222222222/a.png');
    raise exception 'FAIL: wrote into another user''s avatar folder';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- Act as Bob ----------------------------------------------------------
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

do $$ begin
  assert (select count(*) from public.semesters) = 0, 'bob can read alice semesters';
  assert (select count(*) from public.courses) = 0, 'bob can read alice courses';
  assert (select count(*) from public.course_schedules) = 0, 'bob can read alice schedules';
  assert (select count(*) from public.instructors) = 0, 'bob can read alice instructors';
  assert (select count(*) from public.user_preferences) = 1, 'bob sees wrong preferences';
  assert (select count(*) from storage.objects) = 0, 'bob can list alice avatars';
end $$;

-- Bob's updates and deletes against Alice's rows affect nothing.
update public.courses set name = 'Hacked' where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
delete from public.semesters where id = 'aaaaaaaa-0000-4000-8000-000000000001';

-- Bob cannot attach his own course to Alice's semester (composite FK).
do $$ begin
  begin
    insert into public.courses (semester_id, name) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Intruder');
    raise exception 'FAIL: attached course to another user''s semester';
  exception when foreign_key_violation or insufficient_privilege then null;
  end;
end $$;

-- Bob cannot point his preferences at Alice's semester.
do $$ begin
  begin
    update public.user_preferences set current_semester_id = 'aaaaaaaa-0000-4000-8000-000000000001';
    raise exception 'FAIL: referenced another user''s semester';
  exception when foreign_key_violation then null;
  end;
end $$;

-- ---- Anonymous -----------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  begin
    perform count(*) from public.courses;
    raise exception 'FAIL: anon could query courses';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- Back as superuser: verify Bob changed nothing, then cascade --------
reset role;
do $$ begin
  assert (select name from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1') = 'Mechanics', 'bob modified alice course';
  assert (select count(*) from public.semesters) = 1, 'bob deleted alice semester';
end $$;

-- Deleting a semester clears the preference pointer and cascades to courses.
delete from public.semesters where id = 'aaaaaaaa-0000-4000-8000-000000000001';
do $$ begin
  assert (select current_semester_id from public.user_preferences where user_id = '11111111-1111-4111-8111-111111111111') is null, 'current semester not cleared';
  assert (select count(*) from public.course_schedules) = 0, 'schedules not cascaded';
end $$;

-- Deleting the auth user removes every owned row (account deletion).
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
do $$ begin
  assert (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111') = 0, 'profile not deleted';
  assert (select count(*) from public.user_preferences where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'prefs not deleted';
end $$;

select 'RLS tests passed' as result;
rollback;
