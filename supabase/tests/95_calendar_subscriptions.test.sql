-- Calendar feed subscriptions: owner-only, https only, events cascade with their subscription.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temp table t_sub (id uuid) on commit drop;
with x as (insert into public.calendar_subscriptions (name, url) values ('Uni', 'https://calendar.example.com/feed.ics') returning id) insert into t_sub select id from x;
insert into public.calendar_events (title, all_day, start_date, end_date, subscription_id, external_uid)
  select 'Feed event', true, '2026-12-10', '2026-12-10', id, 'sub:' || id || ':1' from t_sub;

do $$ begin
  begin
    insert into public.calendar_subscriptions (name, url) values ('Bad', 'http://insecure.example.com/feed.ics');
    raise exception 'FAIL: http feed accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.calendar_subscriptions (name, url) values ('Dup', 'https://calendar.example.com/feed.ics');
    raise exception 'FAIL: duplicate feed accepted';
  exception when unique_violation then null;
  end;
end $$;

-- Bob sees nothing and cannot attach events to Alice's subscription.
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
declare n int;
begin
  select count(*) into n from public.calendar_subscriptions;
  if n <> 0 then raise exception 'FAIL: saw another user''s subscription'; end if;
  begin
    insert into public.calendar_events (title, all_day, start_date, end_date, subscription_id) select 'x', true, '2026-12-10', '2026-12-10', id from t_sub;
    raise exception 'FAIL: cross-user subscription reference accepted';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Deleting the subscription removes its events.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
delete from public.calendar_subscriptions;
do $$ begin
  if exists (select 1 from public.calendar_events where title = 'Feed event') then raise exception 'FAIL: feed events not removed'; end if;
end $$;
reset role;
select 'Calendar subscription tests passed' as result;
rollback;
