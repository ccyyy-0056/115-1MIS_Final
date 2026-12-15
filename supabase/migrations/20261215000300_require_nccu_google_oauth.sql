begin;

create schema campusbuy_private;
revoke all on schema campusbuy_private from public, anon, authenticated;
grant usage on schema campusbuy_private to authenticated, supabase_auth_admin;

-- GoTrue verifies Google's ID token and stores its hd in custom_claims.
-- The legacy Google UserInfo response has a different issuer and no such claim.
create function campusbuy_private.valid_google_claims(p_claims jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    p_claims ->> 'iss' in ('https://accounts.google.com', 'accounts.google.com')
    and p_claims -> 'email_verified' = 'true'::jsonb
    and lower(p_claims ->> 'email') ~ '^[^@[:space:]]+@g[.]nccu[.]edu[.]tw$'
    and p_claims #> '{custom_claims,hd}' = '"g.nccu.edu.tw"'::jsonb,
    false
  )
$$;
revoke all on function campusbuy_private.valid_google_claims(jsonb) from public, anon, authenticated;
grant execute on function campusbuy_private.valid_google_claims(jsonb) to supabase_auth_admin;

-- Reuse the existing Before User Created hook. Only Auth can invoke it.
create or replace function public.campusbuy_require_nccu_signup_email(event jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_user jsonb := event -> 'user';
  v_claims jsonb := v_user -> 'user_metadata';
begin
  if v_user #>> '{app_metadata,provider}' is distinct from 'google'
     or not campusbuy_private.valid_google_claims(v_claims)
     or lower(v_user ->> 'email') is distinct from lower(v_claims ->> 'email') then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'STUDENT_GOOGLE_REQUIRED'));
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function public.campusbuy_require_nccu_signup_email(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.campusbuy_require_nccu_signup_email(jsonb) to supabase_auth_admin;

create function campusbuy_private.guard_oauth_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.provider in ('email', 'phone') then return new; end if;
  if new.provider is distinct from 'google'
     or (tg_op = 'INSERT' and not campusbuy_private.valid_google_claims(new.identity_data)) then
    raise exception 'STUDENT_GOOGLE_REQUIRED' using errcode = '42501';
  end if;
  -- Persist a changed Google identity so later requests lose access if its claims stop qualifying.
  return new;
end $$;
revoke all on function campusbuy_private.guard_oauth_identity() from public, anon, authenticated;
create trigger campusbuy_google_oauth_identity
  before insert or update of provider, identity_data on auth.identities
  for each row execute function campusbuy_private.guard_oauth_identity();

-- auth.identities is written by Auth. User-editable metadata is never used for access.
create function campusbuy_private.has_nccu_google_identity(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.users u join auth.identities i on i.user_id = u.id
    where u.id = p_user_id and i.provider = 'google'
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
      and i.provider_id = i.identity_data ->> 'sub'
      and lower(u.email) = lower(i.identity_data ->> 'email')
      and campusbuy_private.valid_google_claims(i.identity_data)
  ) and not exists (
    select 1 from auth.identities i
    where i.user_id = p_user_id and i.provider not in ('google', 'email', 'phone')
  )
$$;
revoke all on function campusbuy_private.has_nccu_google_identity(uuid) from public, anon, authenticated;

-- Supabase AMR identifies OAuth sessions. Google is the only allowed OAuth provider.
create function campusbuy_private.has_nccu_google_session()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() -> 'amr') @> '[{"method":"oauth"}]'::jsonb, false)
    and (auth.jwt() ->> 'client_id') is null
    and exists (
      select 1 from auth.sessions s
      where s.id = public.campusbuy_current_session() and s.user_id = auth.uid()
        and (s.not_after is null or s.not_after > now())
    )
    and campusbuy_private.has_nccu_google_identity(auth.uid())
$$;
revoke all on function campusbuy_private.has_nccu_google_session() from public, anon, authenticated;
grant execute on function campusbuy_private.has_nccu_google_session() to authenticated;

create function campusbuy_private.has_current_student_session()
returns boolean language sql stable security definer set search_path = '' as $$
  select campusbuy_private.has_nccu_google_session() and exists (
    select 1 from public.user_sessions s
    where s.user_id = auth.uid() and s.session_id = public.campusbuy_current_session()
  )
$$;
revoke all on function campusbuy_private.has_current_student_session() from public, anon, authenticated;
grant execute on function campusbuy_private.has_current_student_session() to authenticated;

-- auth.users is inserted before the provider identity exists. Provision through claim_session instead.
drop trigger campusbuy_auth_user_created on auth.users;
drop function public.campusbuy_create_user_profile();

create function campusbuy_private.guard_student_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not campusbuy_private.has_nccu_google_identity(new.id) then
    raise exception 'STUDENT_GOOGLE_REQUIRED' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function campusbuy_private.guard_student_profile() from public, anon, authenticated;
create trigger campusbuy_verified_profile
  before insert or update of id on public.profiles
  for each row execute function campusbuy_private.guard_student_profile();

create or replace function public.claim_session(p_device text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_session uuid := public.campusbuy_current_session();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not campusbuy_private.has_nccu_google_session() then
    raise exception 'STUDENT_GOOGLE_REQUIRED' using errcode = '42501';
  end if;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  insert into public.user_sessions (user_id, session_id, device, claimed_at)
  values (v_uid, v_session, left(coalesce(p_device, ''), 120), now())
  on conflict (user_id) do update
    set session_id = excluded.session_id, device = excluded.device, claimed_at = excluded.claimed_at;
end $$;

create or replace function public.campusbuy_require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_latest uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not campusbuy_private.has_nccu_google_session() then
    raise exception 'STUDENT_GOOGLE_REQUIRED' using errcode = '42501';
  end if;
  select session_id into v_latest from public.user_sessions where user_id = v_uid;
  if v_latest is null then raise exception 'SESSION_UNKNOWN'; end if;
  if public.campusbuy_current_session() is distinct from v_latest then raise exception 'SESSION_REPLACED'; end if;
  return v_uid;
end $$;

-- Restrictive policies combine with the existing ownership/visibility policies using AND.
do $$
declare v_table text;
begin
  foreach v_table in array array[
    'profiles', 'system_settings', 'app_admins', 'restaurants', 'pickup_locations', 'runs', 'orders',
    'order_items', 'active_participations', 'point_wallets', 'point_transactions',
    'pickup_verifications', 'messages', 'disputes', 'helper_buyer_heart_contributions'
  ] loop
    execute format(
      'create policy campusbuy_require_student on public.%I as restrictive for all to authenticated
       using ((select campusbuy_private.has_current_student_session()))
       with check ((select campusbuy_private.has_current_student_session()))',
      v_table
    );
  end loop;
end $$;

-- A replaced but still authenticated Google session must be able to receive its own Realtime notice.
create policy campusbuy_require_student on public.user_sessions as restrictive for select to authenticated
  using ((select campusbuy_private.has_nccu_google_session()));

create or replace function public.campusbuy_is_run_member(p_run_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select campusbuy_private.has_current_student_session() and (
    exists (select 1 from public.runs r where r.id = p_run_id and r.helper_id = (select auth.uid()))
    or exists (select 1 from public.orders o
      where o.run_id = p_run_id and o.buyer_id = (select auth.uid()) and o.status <> 'CANCELLED')
  )
$$;

-- SECURITY DEFINER RPCs must check the student session even when they bypass table RLS.
create or replace function public.list_open_runs()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.campusbuy_require_uid();
  return coalesce((
    select jsonb_agg(public.campusbuy_run_json(r.id)
      order by case when coalesce(w.available, 0) = 0 then 0 else 1 end, r.order_deadline)
    from public.runs r left join public.point_wallets w on w.user_id = r.helper_id
    where r.status = 'OPEN' and r.order_deadline > now()
  ), '[]'::jsonb);
end $$;

create or replace function public.list_my_history()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.campusbuy_require_uid();
begin
  return jsonb_build_object(
    'as_helper', coalesce((select jsonb_agg(public.campusbuy_run_json(r.id) order by r.created_at desc)
                           from (select id, created_at from public.runs where helper_id = v_uid order by created_at desc limit 50) r), '[]'::jsonb),
    'as_buyer', coalesce((select jsonb_agg(public.campusbuy_order_json(o.id) || jsonb_build_object('run', public.campusbuy_run_json(o.run_id))
                           order by o.created_at desc)
                          from (select id, run_id, created_at from public.orders where buyer_id = v_uid order by created_at desc limit 50) o), '[]'::jsonb));
end $$;

create or replace function public.admin_list_restaurants()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.campusbuy_require_uid();
begin
  if not exists (select 1 from public.app_admins where user_id = v_uid) then raise exception 'NOT_ADMIN'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.name, r.id) from public.restaurants r), '[]'::jsonb);
end $$;

create or replace function public.admin_set_restaurant_active(p_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_row public.restaurants%rowtype;
begin
  if not exists (select 1 from public.app_admins where user_id = v_uid) then raise exception 'NOT_ADMIN'; end if;
  if p_active is null then raise exception 'RESTAURANT_INVALID'; end if;
  update public.restaurants set is_active = p_active where id = p_id returning * into v_row;
  if not found then raise exception 'RESTAURANT_NOT_FOUND'; end if;
  return to_jsonb(v_row);
end $$;

-- pg_cron keeps its owner-only entry point. The app's fallback uses the guarded RPC.
revoke execute on function public.expire_runs() from public, anon, authenticated;
create function public.expire_runs_for_student()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.campusbuy_require_uid();
  return public.expire_runs();
end $$;
revoke all on function public.expire_runs_for_student() from public, anon, authenticated;
grant execute on function public.expire_runs_for_student() to authenticated;

notify pgrst, 'reload schema';
commit;
