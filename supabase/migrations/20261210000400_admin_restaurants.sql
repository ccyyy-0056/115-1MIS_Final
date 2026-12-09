-- 管理者透過 Leaflet 選點後管理 Helper 的可選店家。
-- 前置：profiles、V0.2 schema / functions；既有店家資料不受影響。
begin;

create or replace function public.admin_list_restaurants()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'NOT_ADMIN';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.name, r.id) from public.restaurants r), '[]'::jsonb);
end $$;

create or replace function public.admin_save_restaurant(
  p_id uuid, p_name text, p_address text, p_lat double precision, p_lng double precision,
  p_category text default '', p_description text default ''
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row public.restaurants%rowtype;
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'NOT_ADMIN';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_address is null or char_length(btrim(p_address)) not between 1 and 200
     or char_length(btrim(coalesce(p_category, ''))) > 40
     or char_length(btrim(coalesce(p_description, ''))) > 500
     or p_lat is null or not (p_lat between -90 and 90)
     or p_lng is null or not (p_lng between -180 and 180) then
    raise exception 'RESTAURANT_INVALID';
  end if;
  if p_id is null then
    insert into public.restaurants (name, address, lat, lng, category, description)
    values (btrim(p_name), btrim(p_address), p_lat, p_lng, btrim(coalesce(p_category, '')), btrim(coalesce(p_description, '')))
    returning * into v_row;
  else
    update public.restaurants set name = btrim(p_name), address = btrim(p_address),
      lat = p_lat, lng = p_lng, category = btrim(coalesce(p_category, '')),
      description = btrim(coalesce(p_description, ''))
    where id = p_id returning * into v_row;
    if not found then raise exception 'RESTAURANT_NOT_FOUND'; end if;
  end if;
  return to_jsonb(v_row);
end $$;

create or replace function public.admin_set_restaurant_active(p_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row public.restaurants%rowtype;
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    raise exception 'NOT_ADMIN';
  end if;
  if p_active is null then raise exception 'RESTAURANT_INVALID'; end if;
  update public.restaurants set is_active = p_active where id = p_id returning * into v_row;
  if not found then raise exception 'RESTAURANT_NOT_FOUND'; end if;
  return to_jsonb(v_row);
end $$;

revoke all on function public.admin_list_restaurants() from public, anon, authenticated;
revoke all on function public.admin_save_restaurant(uuid, text, text, double precision, double precision, text, text) from public, anon, authenticated;
revoke all on function public.admin_set_restaurant_active(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_list_restaurants() to authenticated;
grant execute on function public.admin_save_restaurant(uuid, text, text, double precision, double precision, text, text) to authenticated;
grant execute on function public.admin_set_restaurant_active(uuid, boolean) to authenticated;

-- 店家新增／編輯時同步已開啟的 Helper 名單；未啟用 Realtime 時仍可重新整理。
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'restaurants') then
    alter publication supabase_realtime add table public.restaurants;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
