begin;

-- 在 Authentication → Hooks 將這個函式設為 Before User Created。
create or replace function public.campusbuy_require_nccu_signup_email(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(lower(event -> 'user' ->> 'email'), '') !~ '^[^@[:space:]]+@g[.]nccu[.]edu[.]tw$' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 400,
        'message', 'CampusBuy signups require an @g.nccu.edu.tw email address.'
      )
    );
  end if;

  return '{}'::jsonb;
end;
$$;

revoke all on function public.campusbuy_require_nccu_signup_email(jsonb) from public, anon, authenticated, service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.campusbuy_require_nccu_signup_email(jsonb) to supabase_auth_admin;

commit;
