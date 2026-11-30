-- Phase 5: flashcards, practice, mistakes, knowledge map.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.semesters (id, name, start_date, end_date) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Fall', '2026-10-01', '2027-02-01');
insert into public.courses (id, semester_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Physics');
insert into public.knowledge_nodes (id, course_id, name) values
  ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Kinematics'),
  ('aaaaaaaa-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Dynamics');
insert into public.knowledge_edges (from_node_id, to_node_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a2');
insert into public.flashcard_decks (id, course_id, name) values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Mechanics');
insert into public.flashcards (id, deck_id, node_id, kind, front, back, cloze_index) values
  ('aaaaaaaa-0000-4000-8000-0000000000f1', 'aaaaaaaa-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000a2', 'cloze', 'F = {{c1::ma}}', '', 1);
insert into public.flashcard_reviews (card_id, rating, state_before, stability, difficulty) values ('aaaaaaaa-0000-4000-8000-0000000000f1', 3, 'new', 3.1, 5.3);
insert into public.practice_sets (id, course_id, title, time_limit_minutes) values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000c1', 'Midterm mock', 60);
insert into public.questions (id, set_id, node_id, kind, prompt, answer) values
  ('aaaaaaaa-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-0000000000a2', 'numeric', 'g?', '{"value":9.81,"tolerance":0.05}');
insert into public.test_attempts (id, set_id, mode) values ('aaaaaaaa-0000-4000-8000-0000000000b9', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'mock');
insert into public.question_attempts (attempt_id, question_id, response, outcome, points_awarded) values
  ('aaaaaaaa-0000-4000-8000-0000000000b9', 'aaaaaaaa-0000-4000-8000-0000000000b1', '{"value":9.8}', 'correct', 1);
insert into public.mistakes (course_id, node_id, question_id, source, category, description) values
  ('aaaaaaaa-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-0000000000b1', 'practice', 'calculation', 'Forgot to square v');
insert into public.ai_usage (feature, model) values ('flashcard_generation', 'claude-opus-5-5');

do $$ begin
  begin
    insert into public.flashcards (deck_id, kind, front) values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'cloze', 'x');
    raise exception 'FAIL: cloze without index accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.knowledge_edges (from_node_id, to_node_id) values ('aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1');
    raise exception 'FAIL: self edge accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.flashcard_reviews (card_id, rating, state_before, stability, difficulty) values ('aaaaaaaa-0000-4000-8000-0000000000f1', 5, 'review', 1, 5);
    raise exception 'FAIL: rating 5 accepted';
  exception when check_violation then null;
  end;
  begin
    update public.flashcards set difficulty = 11;
    raise exception 'FAIL: difficulty > 10 accepted';
  exception when check_violation then null;
  end;
  begin
    update public.question_attempts set outcome = 'perfect';
    raise exception 'FAIL: invalid outcome accepted';
  exception when check_violation then null;
  end;
  begin
    update public.flashcard_decks set desired_retention = 0.5;
    raise exception 'FAIL: retention 0.5 accepted';
  exception when check_violation then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.flashcards) = 0, 'bob sees cards';
  assert (select count(*) from public.questions) = 0, 'bob sees questions';
  assert (select count(*) from public.mistakes) = 0, 'bob sees mistakes';
  assert (select count(*) from public.knowledge_nodes) = 0, 'bob sees nodes';
end $$;
insert into public.flashcard_decks (id, name) values ('bbbbbbbb-0000-4000-8000-0000000000d1', 'Mine');
do $$ begin
  begin
    insert into public.flashcards (deck_id, node_id, front) values ('bbbbbbbb-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 'steal');
    raise exception 'FAIL: card linked to another user''s concept';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.flashcard_reviews (card_id, rating, state_before, stability, difficulty) values ('aaaaaaaa-0000-4000-8000-0000000000f1', 3, 'new', 1, 5);
    raise exception 'FAIL: review on another user''s card';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.test_attempts (set_id) values ('aaaaaaaa-0000-4000-8000-0000000000e1');
    raise exception 'FAIL: attempt on another user''s set';
  exception when foreign_key_violation then null;
  end;
end $$;

reset role;
-- Deleting a concept unlinks cards, questions and mistakes; deleting the course removes the map and keeps decks/sets.
delete from public.knowledge_nodes where id = 'aaaaaaaa-0000-4000-8000-0000000000a2';
do $$ begin
  assert (select node_id from public.flashcards where id = 'aaaaaaaa-0000-4000-8000-0000000000f1') is null, 'card not unlinked';
  assert (select node_id from public.questions where id = 'aaaaaaaa-0000-4000-8000-0000000000b1') is null, 'question not unlinked';
  assert (select count(*) from public.knowledge_edges) = 0, 'edge not cascaded';
end $$;
delete from public.courses where id = 'aaaaaaaa-0000-4000-8000-0000000000c1';
do $$ begin
  assert (select count(*) from public.knowledge_nodes where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'nodes not cascaded';
  assert (select course_id from public.flashcard_decks where id = 'aaaaaaaa-0000-4000-8000-0000000000d1') is null, 'deck not unlinked';
  assert (select count(*) from public.mistakes where course_id is null) = 1, 'mistake not unlinked';
end $$;
delete from public.questions where id = 'aaaaaaaa-0000-4000-8000-0000000000b1';
do $$ begin
  assert (select count(*) from public.question_attempts) = 0, 'question attempts not cascaded';
  assert (select question_id from public.mistakes limit 1) is null, 'mistake question not unlinked';
end $$;
select 'Phase 5 RLS tests passed' as result;
rollback;
