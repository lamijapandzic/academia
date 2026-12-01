-- Phase 8: security audit log.
-- Append-only per-user record of security-relevant events. Users can read
-- their own entries; nobody can edit or delete them through the API (rows go
-- away only when the account is deleted, or by an operator retention job).

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$' and char_length(action) <= 60),
  entity text check (entity is null or char_length(entity) <= 60),
  entity_id uuid,
  details jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 4096),
  created_at timestamptz not null default now()
);
create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

alter table public.audit_logs enable row level security;
create policy "audit_logs: owner reads" on public.audit_logs for select to authenticated using (user_id = auth.uid());
-- No insert/update/delete policies: rows are written only by the security-definer functions below.
revoke all on public.audit_logs from anon;
revoke insert, update, delete on public.audit_logs from authenticated;

-- Internal writer used by triggers. Skips service-role/background contexts (no auth.uid()).
create or replace function public.write_audit(p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.audit_logs (user_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;
revoke all on function public.write_audit(text, text, uuid, jsonb) from public, anon, authenticated;

-- Events the app reports from the browser (e.g. a data export). Restricted to an allow-list.
create or replace function public.log_audit_event(p_action text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_action not in ('account.signed_in', 'account.password_changed', 'data.exported', 'data.imported', 'integration.imported') then
    raise exception 'unknown audit action' using errcode = '22023';
  end if;
  if (select count(*) from public.audit_logs where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many audit events' using errcode = '54000';
  end if;
  perform public.write_audit(p_action, null, null, jsonb_strip_nulls(coalesce(p_details, '{}'::jsonb)) || jsonb_build_object('reported_by', 'app'));
end $$;
revoke all on function public.log_audit_event(text, jsonb) from public, anon;
grant execute on function public.log_audit_event(text, jsonb) to authenticated;

-- Portfolio visibility.
create or replace function public.audit_portfolio_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.is_public then perform public.write_audit('portfolio.published', 'portfolio_profiles', new.id, jsonb_build_object('slug', new.slug)); end if;
  elsif new.is_public is distinct from old.is_public then
    perform public.write_audit(case when new.is_public then 'portfolio.published' else 'portfolio.unpublished' end, 'portfolio_profiles', new.id, jsonb_build_object('slug', new.slug));
  elsif new.slug is distinct from old.slug then
    perform public.write_audit('portfolio.address_changed', 'portfolio_profiles', new.id, jsonb_build_object('from', old.slug, 'to', new.slug));
  end if;
  return null;
end $$;
create trigger portfolio_profiles_audit after insert or update on public.portfolio_profiles for each row execute function public.audit_portfolio_profile();

create or replace function public.audit_portfolio_project() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.is_public) or (tg_op = 'UPDATE' and new.is_public and not old.is_public) then
    perform public.write_audit('portfolio.item_published', 'portfolio_projects', new.id, jsonb_build_object('title', left(new.title, 120)));
  elsif tg_op = 'UPDATE' and old.is_public and not new.is_public then
    perform public.write_audit('portfolio.item_unpublished', 'portfolio_projects', new.id, jsonb_build_object('title', left(new.title, 120)));
  end if;
  return null;
end $$;
create trigger portfolio_projects_audit after insert or update on public.portfolio_projects for each row execute function public.audit_portfolio_project();

-- Study groups and membership.
create or replace function public.audit_study_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('group.created', 'study_groups', new.id, jsonb_build_object('name', left(new.name, 120)));
  else
    perform public.write_audit('group.deleted', 'study_groups', old.id, jsonb_build_object('name', left(old.name, 120)));
  end if;
  return null;
end $$;
create trigger study_groups_audit after insert or delete on public.study_groups for each row execute function public.audit_study_group();

create or replace function public.audit_group_member() returns trigger
language plpgsql security definer set search_path = public as $$
declare g_name text;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' then return null; end if; -- covered by group.created
    select name into g_name from public.study_groups where id = new.group_id;
    perform public.write_audit('group.joined', 'study_groups', new.group_id, jsonb_build_object('name', left(g_name, 120)));
  else
    select name into g_name from public.study_groups where id = old.group_id;
    if g_name is null then return null; end if; -- the whole group is being deleted
    if old.user_id = auth.uid() then
      perform public.write_audit('group.left', 'study_groups', old.group_id, jsonb_build_object('name', left(g_name, 120)));
    else
      perform public.write_audit('group.member_removed', 'study_groups', old.group_id, jsonb_build_object('name', left(g_name, 120), 'member', left(old.display_name, 80)));
    end if;
  end if;
  return null;
end $$;
create trigger group_members_audit after insert or delete on public.group_members for each row execute function public.audit_group_member();

-- AI consent changes.
create or replace function public.audit_preferences() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ai_enabled is distinct from old.ai_enabled then
    perform public.write_audit(case when new.ai_enabled then 'ai.enabled' else 'ai.disabled' end, 'user_preferences', null, '{}'::jsonb);
  end if;
  return null;
end $$;
create trigger user_preferences_audit after update on public.user_preferences for each row execute function public.audit_preferences();

revoke all on function public.audit_portfolio_profile(), public.audit_portfolio_project(), public.audit_study_group(), public.audit_group_member(), public.audit_preferences() from public, anon, authenticated;
