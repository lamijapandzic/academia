-- Phase 7: references, writing, lectures, opportunities, portfolio (public read), finance, study groups.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test'),
  ('33333333-3333-4333-8333-333333333333', 'carol@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public."references" (citation_key, title, authors, year, doi) values ('curie1904', 'Radioactive substances', '[{"family":"Curie","given":"Marie"}]', 1904, '10.1000/xyz123');
insert into public.opportunities (title, kind, deadline) values ('Summer research', 'research', '2027-03-01');
insert into public.expenses (amount, category) values (12.50, 'Books');
insert into public.budgets (category, monthly_limit) values ('Books', 100);
insert into public.portfolio_profiles (slug, display_name, is_public) values ('alice-curie', 'Alice', true);
insert into public.portfolio_projects (title, is_public) values ('Public project', true), ('Private project', false);

do $$ begin
  begin
    insert into public."references" (citation_key, title, doi) values ('bad key!', 'x', null);
    raise exception 'FAIL: invalid citation key accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public."references" (citation_key, title, doi) values ('k2', 'x', 'not-a-doi');
    raise exception 'FAIL: invalid DOI accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.expenses (amount, category) values (-5, 'x');
    raise exception 'FAIL: negative amount accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.portfolio_profiles (slug, display_name) values ('Bad Slug', 'x');
    raise exception 'FAIL: invalid slug accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.opportunities (title, url) values ('x', 'javascript:alert(1)');
    raise exception 'FAIL: javascript URL accepted';
  exception when check_violation then null;
  end;
end $$;

-- Study groups: Alice creates a group; Bob joins with the code; Carol can't see it.
create temp table t_ids (gid uuid, code text);
grant all on t_ids to authenticated;
insert into t_ids (gid) select public.create_group('Physics study group', 'Weekly problem sessions', 'Alice');
update t_ids set code = (select invite_code from public.study_groups where id = (select gid from t_ids));
insert into public.group_posts (group_id, body) select gid, 'Meet Thursday 5pm' from t_ids;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.study_groups) = 0, 'bob sees group before joining';
  assert (select count(*) from public."references") = 0, 'bob sees references';
  assert (select count(*) from public.expenses) = 0, 'bob sees expenses';
  -- Public portfolio is readable by others, private projects are not.
  assert (select count(*) from public.portfolio_profiles where slug = 'alice-curie') = 1, 'public profile hidden';
  assert (select count(*) from public.portfolio_projects) = 1, 'private project visible or public hidden';
  begin
    insert into public.group_members (group_id, user_id, role, display_name) select gid, '22222222-2222-4222-8222-222222222222', 'owner', 'Bob' from t_ids;
    raise exception 'FAIL: joined as owner without the code';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.join_group('ZZZZZZZZ', 'Bob');
    raise exception 'FAIL: unknown code accepted';
  exception when no_data_found then null;
  end;
end $$;
select public.join_group((select code from t_ids), 'Bob');
do $$ begin
  assert (select count(*) from public.study_groups) = 1, 'bob cannot see group after joining';
  assert (select count(*) from public.group_members) = 2, 'bob cannot see members';
  assert (select count(*) from public.group_posts) = 1, 'bob cannot read posts';
end $$;
insert into public.group_posts (group_id, body) select gid, 'I will bring past papers' from t_ids;
do $$ begin
  begin
    update public.study_groups set name = 'Hijacked';
    if (select name from public.study_groups limit 1) = 'Hijacked' then raise exception 'FAIL: member renamed the group'; end if;
  end;
  begin
    delete from public.group_posts where body = 'Meet Thursday 5pm';
    if (select count(*) from public.group_posts where body = 'Meet Thursday 5pm') = 0 then raise exception 'FAIL: member deleted another member''s post'; end if;
  end;
end $$;

select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$ begin
  assert (select count(*) from public.study_groups) = 0, 'carol sees group';
  assert (select count(*) from public.group_posts) = 0, 'carol sees posts';
  begin
    insert into public.group_posts (group_id, body) select gid, 'spam' from t_ids;
    raise exception 'FAIL: non-member posted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Anonymous visitors see only public portfolio data.
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.portfolio_profiles) = 1, 'anon cannot read public profile';
  assert (select count(*) from public.portfolio_projects) = 1, 'anon sees private projects';
end $$;
do $$ begin
  begin
    perform count(*) from public.expenses;
    raise exception 'FAIL: anon can read expenses';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Owner removes Bob; Bob leaves no trace in the group.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
delete from public.group_members where user_id = '22222222-2222-4222-8222-222222222222';
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$ begin
  assert (select count(*) from public.study_groups) = 0, 'removed member still sees group';
end $$;
reset role;
select 'Phase 7 RLS tests passed' as result;
rollback;
