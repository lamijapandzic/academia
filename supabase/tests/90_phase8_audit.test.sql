-- Phase 8: audit log is owner-readable, append-only, and written by triggers.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alice@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'bob@example.test');
insert into public.user_preferences (user_id) values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222') on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.portfolio_profiles (slug, display_name, is_public) values ('alice-a', 'Alice', false);
update public.portfolio_profiles set is_public = true;
update public.portfolio_profiles set is_public = false;
update public.user_preferences set ai_enabled = false;
create temp table t_g (gid uuid, code text) on commit drop;
insert into t_g (gid) select public.create_group('Audit group', null, 'Alice');
update t_g set code = (select invite_code from public.study_groups where id = t_g.gid);
select public.log_audit_event('data.exported', '{"format":"json"}');

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select public.join_group((select code from t_g), 'Bob');
delete from public.group_members where user_id = auth.uid();

do $$
declare n int;
begin
  -- Bob sees only his own events.
  select count(*) into n from public.audit_logs where user_id <> auth.uid();
  if n <> 0 then raise exception 'FAIL: saw another user''s audit events'; end if;
  if not exists (select 1 from public.audit_logs where action = 'group.joined') then raise exception 'FAIL: join not logged'; end if;
  if not exists (select 1 from public.audit_logs where action = 'group.left') then raise exception 'FAIL: leave not logged'; end if;

  -- Append-only for users.
  begin
    insert into public.audit_logs (action) values ('account.signed_in');
    raise exception 'FAIL: direct insert allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.log_audit_event('portfolio.published', '{}');
    raise exception 'FAIL: arbitrary action accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.write_audit('ai.enabled', null, null, '{}');
    raise exception 'FAIL: internal writer callable';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
declare n int;
begin
  update public.audit_logs set action = 'x.y';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: audit rows editable'; end if;
exception when insufficient_privilege then null;
end $$;
do $$
declare acts text[];
begin
  select array_agg(action order by created_at, action) into acts from public.audit_logs;
  if not (acts @> array['portfolio.published', 'portfolio.unpublished', 'ai.disabled', 'group.created', 'data.exported']) then
    raise exception 'FAIL: missing events %', acts;
  end if;
  if exists (select 1 from public.audit_logs where action = 'data.exported' and details->>'reported_by' <> 'app') then raise exception 'FAIL: app events not labelled'; end if;
end $$;

reset role;
set local role anon;
do $$ begin
  perform 1 from public.audit_logs;
  raise exception 'FAIL: anon can read audit logs';
exception when insufficient_privilege then null;
end $$;
reset role;
select 'Phase 8 audit tests passed' as result;
rollback;
