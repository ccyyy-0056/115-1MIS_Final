-- Helper 開團菜單：開團時列出可代買的餐點與價格（NT$ 整數），Buyer 只能從菜單選。
-- 菜單隨代買團保存，發布後不可修改。menu 為 null 的代買團（舊資料或舊版前端建立）
-- 維持 Buyer 自行輸入餐點的行為。整份放在交易內，任何一步失敗都不會留下半套結構。
begin;

alter table public.runs add column menu jsonb
  check (menu is null or (jsonb_typeof(menu) = 'array' and jsonb_array_length(menu) > 0));

alter table public.order_items add column menu_item_id uuid;
alter table public.order_items add column price int check (price between 1 and 100000);

-- 驗證菜單並為每項餐點產生 id
create function public.campusbuy_build_menu(p_menu jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_item jsonb;
  v_name text;
  v_price text;
  v_seen text[] := '{}';
  v_menu jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_menu) <> 'array' then raise exception 'MENU_REQUIRED'; end if;
  if jsonb_array_length(p_menu) = 0 then raise exception 'MENU_REQUIRED'; end if;
  for v_item in select * from jsonb_array_elements(p_menu) loop
    v_name := btrim(coalesce(v_item ->> 'name', ''));
    v_price := coalesce(v_item ->> 'price', '');
    if v_name = '' or char_length(v_name) > 20 then raise exception 'MENU_NAME_INVALID'; end if;
    if v_price !~ '^[0-9]{1,6}$' then raise exception 'MENU_PRICE_INVALID'; end if;
    if v_price::int < 1 or v_price::int > 100000 then raise exception 'MENU_PRICE_INVALID'; end if;
    if v_name = any (v_seen) then raise exception 'MENU_DUPLICATE'; end if;
    v_seen := v_seen || v_name;
    v_menu := v_menu || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'name', v_name, 'price', v_price::int));
  end loop;
  return v_menu;
end $$;

-- ════════════════ 開團 ════════════════

-- 移除舊的 6 參數版本，避免與新版形成多載歧義。p_menu 可省略，舊版前端照常可用。
drop function public.create_run(uuid, uuid, int, timestamptz, timestamptz, text);

create function public.create_run(
  p_restaurant_id uuid, p_pickup_location_id uuid, p_max_orders int,
  p_order_deadline timestamptz, p_pickup_time timestamptz, p_notes text default '', p_menu jsonb default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run uuid;
  v_menu jsonb;
begin
  if exists (select 1 from public.active_participations where user_id = v_uid) then
    raise exception 'ALREADY_PARTICIPATING';
  end if;
  perform public.campusbuy_validate_run(p_restaurant_id, p_pickup_location_id, p_max_orders,
    p_order_deadline, p_pickup_time, p_notes);
  if p_menu is not null then v_menu := public.campusbuy_build_menu(p_menu); end if;

  insert into public.runs (helper_id, restaurant_id, pickup_location_id, max_orders, order_deadline, pickup_time, notes, menu)
  values (v_uid, p_restaurant_id, p_pickup_location_id, p_max_orders, p_order_deadline, p_pickup_time, btrim(coalesce(p_notes, '')), v_menu)
  returning id into v_run;

  begin
    insert into public.active_participations (user_id, run_id, role) values (v_uid, v_run, 'HELPER');
  exception when unique_violation then
    raise exception 'ALREADY_PARTICIPATING';
  end;

  perform public.campusbuy_post_system(v_run, '代買團已發布，等待同學加入。');
  return v_run;
end $$;

-- 修改開團條件：有菜單的團不可更換餐廳，菜單本身也不在可修改欄位內
create or replace function public.update_run(
  p_run_id uuid, p_restaurant_id uuid, p_pickup_location_id uuid, p_max_orders int,
  p_order_deadline timestamptz, p_pickup_time timestamptz, p_notes text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  if v_run.status <> 'OPEN' then raise exception 'RUN_NOT_OPEN'; end if;
  if exists (select 1 from public.orders where run_id = p_run_id and status <> 'CANCELLED') then
    raise exception 'RUN_LOCKED';
  end if;
  if v_run.menu is not null and p_restaurant_id is distinct from v_run.restaurant_id then
    raise exception 'MENU_RESTAURANT_LOCKED';
  end if;
  perform public.campusbuy_validate_run(p_restaurant_id, p_pickup_location_id, p_max_orders,
    p_order_deadline, p_pickup_time, p_notes);
  update public.runs set restaurant_id = p_restaurant_id, pickup_location_id = p_pickup_location_id,
    max_orders = p_max_orders, order_deadline = p_order_deadline, pickup_time = p_pickup_time,
    notes = btrim(coalesce(p_notes, '')), updated_at = now()
  where id = p_run_id;
  perform public.campusbuy_post_system(p_run_id, 'Helper 已更新開團條件。');
end $$;

-- 這位 Helper 以前在同一間餐廳用過的餐點；同名取最近一次的價格
create function public.list_past_menu(p_restaurant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.campusbuy_require_uid();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', d.name, 'price', d.price) order by d.first_used, d.position)
    from (
      select e.item ->> 'name' as name,
        (array_agg((e.item ->> 'price')::int order by r.created_at desc))[1] as price,
        min(r.created_at) as first_used,
        min(e.position) as position
      from public.runs r
      cross join lateral jsonb_array_elements(r.menu) with ordinality as e(item, position)
      where r.helper_id = v_uid and r.restaurant_id = p_restaurant_id and r.menu is not null
      group by e.item ->> 'name'
    ) d
  ), '[]'::jsonb);
end $$;

-- ════════════════ 下單 ════════════════

-- join_run 與 update_order 都透過這個函式寫入餐點。有菜單時名稱與價格一律以菜單為準。
create or replace function public.campusbuy_replace_items(p_order uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  v_dish jsonb;
  v_menu jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_total int := 0;
  v_max int := public.campusbuy_setting_int('max_items_per_order');
  v_name text;
  v_qty int;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ITEMS_REQUIRED';
  end if;
  select r.menu into v_menu from public.orders o join public.runs r on r.id = o.run_id where o.id = p_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_dish := null;
    if v_menu is not null then
      select m into v_dish from jsonb_array_elements(v_menu) m where m ->> 'id' = v_item ->> 'menu_item_id';
      if v_dish is null then raise exception 'MENU_ITEM_NOT_FOUND'; end if;
    end if;
    v_name := btrim(coalesce(case when v_dish is null then v_item ->> 'name' else v_dish ->> 'name' end, ''));
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_name = '' or char_length(v_name) > 60 then raise exception 'ITEM_NAME_INVALID'; end if;
    if v_qty < 1 then raise exception 'ITEM_QUANTITY_INVALID'; end if;
    v_total := v_total + v_qty;
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'name', v_name, 'quantity', v_qty, 'note', left(btrim(coalesce(v_item ->> 'note', '')), 120),
      'menu_item_id', v_dish ->> 'id', 'price', v_dish -> 'price'));
  end loop;
  if v_total > v_max then raise exception 'TOO_MANY_ITEMS'; end if;

  delete from public.order_items where order_id = p_order;
  insert into public.order_items (order_id, name, quantity, note, menu_item_id, price)
  select p_order, e.item ->> 'name', (e.item ->> 'quantity')::int, e.item ->> 'note',
    (e.item ->> 'menu_item_id')::uuid, (e.item ->> 'price')::int
  from jsonb_array_elements(v_rows) with ordinality as e(item, position)
  order by e.position;
end $$;

-- ════════════════ 回傳資料帶出菜單與價格 ════════════════

create or replace function public.campusbuy_run_json(p_run uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'max_orders', r.max_orders, 'order_deadline', r.order_deadline,
    'pickup_time', r.pickup_time, 'notes', r.notes, 'created_at', r.created_at, 'closed_at', r.closed_at, 'ended_at', r.ended_at,
    'menu', r.menu,
    'restaurant', jsonb_build_object('id', s.id, 'name', s.name, 'name_translations', s.name_translations,
      'category', s.category, 'address', s.address, 'description', s.description, 'lat', s.lat, 'lng', s.lng),
    'pickup_location', jsonb_build_object('id', l.id, 'name', l.name, 'description', l.description),
    'helper', jsonb_build_object('id', r.helper_id, 'name', public.campusbuy_display_name(r.helper_id)),
    'active_count', c.n,
    'remaining', greatest(r.max_orders - c.n, 0))
  from public.runs r
  join public.restaurants s on s.id = r.restaurant_id
  join public.pickup_locations l on l.id = r.pickup_location_id
  cross join lateral (select count(*)::int as n from public.orders o where o.run_id = r.id and o.status <> 'CANCELLED') c
  where r.id = p_run
$$;

create or replace function public.campusbuy_order_json(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'run_id', o.run_id, 'status', o.status, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'ended_at', o.ended_at,
    'buyer', jsonb_build_object('id', o.buyer_id, 'name', public.campusbuy_display_name(o.buyer_id)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'note', i.note,
                         'menu_item_id', i.menu_item_id, 'price', i.price) order by i.id)
                       from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'dispute', (select jsonb_build_object('id', d.id, 'status', d.status, 'reason', d.reason, 'resolution', d.resolution,
                  'resolution_note', d.resolution_note, 'created_at', d.created_at, 'resolved_at', d.resolved_at)
                from public.disputes d where d.order_id = o.id order by d.created_at desc limit 1))
  from public.orders o where o.id = p_order
$$;

-- ════════════════ 權限 ════════════════
revoke all on function public.campusbuy_build_menu(jsonb) from public, anon, authenticated;
revoke all on function public.create_run(uuid, uuid, int, timestamptz, timestamptz, text, jsonb) from public, anon;
grant execute on function public.create_run(uuid, uuid, int, timestamptz, timestamptz, text, jsonb) to authenticated;
revoke all on function public.list_past_menu(uuid) from public, anon;
grant execute on function public.list_past_menu(uuid) to authenticated;

commit;

-- 讓 API 立即認得新的函式簽章
notify pgrst, 'reload schema';
