-- Phase 3: documents, notes, versions, links, formulas and the documents bucket.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Fall', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Physics');
insert into public.documents (id, course_id, title, file_path, status)
  values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Lecture 1',
          '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-0000000000d1/l1.pdf', 'ready');
insert into public.notes (id, course_id, document_id, title, content_text)
  values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000d1', 'Kinematics', 'v = d/t'),
         ('aaaaaaaa-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-0000000000c1', null, 'Dynamics', 'F = ma');
insert into public.note_links (source_note_id, target_note_id) values ('aaaaaaaa-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-0000000000a1');
insert into public.note_versions (note_id, title, content) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'Kinematics', '{"type":"doc"}');
insert into public.formulas (course_id, name, latex, variables) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'Newton II', 'F = ma', '[{"symbol":"F","meaning":"force","unit":"N"}]');
insert into storage.objects (bucket_id, name) values ('documents', '11111111-1111-4111-8111-111111111111/aaaaaaaa-0000-4000-8000-0000000000d1/l1.pdf');

do $$ begin
  begin
    insert into public.note_links (source_note_id, target_note_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1');
    raise exception 'FAIL: self link accepted';
  exception when check_violation then null;
  end;
  begin
    update public.documents set file_path = '22222222-2222-4222-8222-222222222222/x.pdf';
    raise exception 'FAIL: document path outside owner folder accepted';
  exception when check_violation then null;
  end;
  begin
    update public.documents set size_bytes = 999999999;
    raise exception 'FAIL: oversized document accepted';
  exception when check_violation then null;
  end;
  begin
    update public.formulas set variables = '{"a":1}';
    raise exception 'FAIL: non-array variables accepted';
  exception when check_violation then null;
  end;
  begin
    update public.notes set content = '[]';
    raise exception 'FAIL: non-object note content accepted';
  exception when check_violation then null;
  end;
end $$;

-- Bob sees nothing of Alice's and cannot link to or upload into her data.
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.documents) = 0, 'bob sees documents';
  assert (select count(*) from public.notes) = 0, 'bob sees notes';
  assert (select count(*) from public.note_versions) = 0, 'bob sees versions';
  assert (select count(*) from public.note_links) = 0, 'bob sees links';
  assert (select count(*) from public.formulas) = 0, 'bob sees formulas';
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 0, 'bob sees alice files';
end $$;
insert into public.notes (id, title) values ('bbbbbbbb-0000-4000-8000-0000000000a1', 'Mine');
do $$ begin
  begin
    insert into public.note_links (source_note_id, target_note_id) values ('bbbbbbbb-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1');
    raise exception 'FAIL: link to another user''s note accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.notes (title, document_id) values ('Steal', 'aaaaaaaa-0000-4000-8000-0000000000d1');
    raise exception 'FAIL: note attached to another user''s document';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.note_versions (note_id, title, content) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'x', '{}');
    raise exception 'FAIL: version written to another user''s note';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('documents', '11111111-1111-4111-8111-111111111111/evil.pdf');
    raise exception 'FAIL: upload into another user''s folder';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.notes set user_id = '11111111-1111-4111-8111-111111111111' where id = 'bbbbbbbb-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: note re-assigned to another user';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
-- Course deletion keeps notes, documents and formulas (unlinked); note deletion cascades versions and links.
delete from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
do $$ begin
  assert (select count(*) from public.notes where user_id = '11111111-1111-4111-8111-111111111111' and course_id is null) = 2, 'notes not unlinked';
  assert (select course_id from public.documents where id = 'aaaaaaaa-0000-4000-8000-0000000000d1') is null, 'document not unlinked';
  assert (select count(*) from public.formulas where course_id is null) = 1, 'formula not unlinked';
end $$;
delete from public.documents where id = 'aaaaaaaa-0000-4000-8000-0000000000d1';
do $$ begin
  assert (select document_id from public.notes where id = 'aaaaaaaa-0000-4000-8000-0000000000a1') is null, 'note not detached from document';
end $$;
delete from public.notes where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
do $$ begin
  assert (select count(*) from public.note_versions) = 0, 'versions not cascaded';
  assert (select count(*) from public.note_links) = 0, 'links not cascaded';
end $$;
select 'Phase 3 RLS tests passed' as result;
rollback;
