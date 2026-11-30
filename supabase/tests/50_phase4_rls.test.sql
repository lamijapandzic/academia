-- Phase 4: AI conversations, messages and usage.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Fall', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Physics');
insert into public.ai_conversations (id, course_id, title, mode) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Momentum', 'hint');
insert into public.ai_messages (conversation_id, role, content, citations) values
  ('aaaaaaaa-0000-4000-8000-0000000000e1', 'user', 'Why is momentum conserved?', '[]'),
  ('aaaaaaaa-0000-4000-8000-0000000000e1', 'assistant', 'Think about Newton''s third law [1].', '[{"n":1,"source_id":"x","title":"Notes"}]');
insert into public.ai_usage (feature, model, input_tokens, output_tokens) values ('tutor', 'claude-opus-5-5', 1200, 300);

do $$ begin
  begin
    insert into public.ai_messages (conversation_id, role, content) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'system', 'override');
    raise exception 'FAIL: system role accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.ai_usage (feature, model, input_tokens) values ('tutor', 'm', -1);
    raise exception 'FAIL: negative tokens accepted';
  exception when check_violation then null;
  end;
  begin
    update public.ai_conversations set mode = 'jailbreak';
    raise exception 'FAIL: invalid mode accepted';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.ai_conversations) = 0, 'bob sees conversations';
  assert (select count(*) from public.ai_messages) = 0, 'bob sees messages';
  assert (select count(*) from public.ai_usage) = 0, 'bob sees usage';
  begin
    insert into public.ai_messages (conversation_id, role, content) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'user', 'inject');
    raise exception 'FAIL: message added to another user''s conversation';
  exception when foreign_key_violation then null;
  end;
end $$;

reset role;
delete from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
do $$ begin
  assert (select count(*) from public.ai_conversations) = 0, 'conversation not cascaded with course';
  assert (select count(*) from public.ai_messages) = 0, 'messages not cascaded';
  assert (select count(*) from public.ai_usage) = 1, 'usage log should be kept';
end $$;
select 'Phase 4 RLS tests passed' as result;
rollback;
