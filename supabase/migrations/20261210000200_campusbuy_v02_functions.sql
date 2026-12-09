-- CampusBuy V0.2：後端交易函式（Supabase RPC）
-- 錯誤以 raise exception '<ERROR_CODE>' 回傳，前端在 src/services/api/errors.js 轉為中文訊息。
-- 鎖定順序一律為 runs → orders → pickup_verifications / point_wallets，避免死結。

begin;

-- ════════════════ 內部工具 ════════════════

create function public.campusbuy_require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return v;
end $$;

create function public.campusbuy_display_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(p.full_name, ''), split_part(u.email, '@', 1), '同學')
  from public.profiles p left join auth.users u on u.id = p.id
  where p.id = p_user
$$;

create function public.campusbuy_new_code()
returns text language sql volatile set search_path = '' as $$
  select lpad((abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::int) % 10000)::text, 4, '0')
$$;

create function public.campusbuy_post_system(p_run uuid, p_body text)
returns void language sql security definer set search_path = '' as $$
  insert into public.messages (run_id, kind, body) values (p_run, 'SYSTEM', p_body)
$$;

create function public.campusbuy_replace_items(p_order uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb;
  v_total int := 0;
  v_max int := public.campusbuy_setting_int('max_items_per_order');
  v_name text;
  v_qty int;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'ITEMS_REQUIRED';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_name := btrim(coalesce(v_item ->> 'name', ''));
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_name = '' or char_length(v_name) > 60 then raise exception 'ITEM_NAME_INVALID'; end if;
    if v_qty < 1 then raise exception 'ITEM_QUANTITY_INVALID'; end if;
    v_total := v_total + v_qty;
  end loop;
  if v_total > v_max then raise exception 'TOO_MANY_ITEMS'; end if;

  delete from public.order_items where order_id = p_order;
  insert into public.order_items (order_id, name, quantity, note)
  select p_order, btrim(e ->> 'name'), (e ->> 'quantity')::int, left(btrim(coalesce(e ->> 'note', '')), 120)
  from jsonb_array_elements(p_items) e;
end $$;

-- 結算單筆訂單的預扣點數。p_mode：REFUND 退回 Buyer；PAYOUT 轉給 Helper。
-- point_tx_once_per_order 唯一索引保證同一訂單不會重複退點或重複發放。
create function public.campusbuy_settle_order(p_order uuid, p_mode text, p_actor uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_buyer uuid;
  v_helper uuid;
  v_amount int;
begin
  select o.buyer_id, r.helper_id into v_buyer, v_helper
  from public.orders o join public.runs r on r.id = o.run_id where o.id = p_order;

  select -delta_available into v_amount from public.point_transactions
  where order_id = p_order and user_id = v_buyer and kind = 'HOLD';
  if v_amount is null then raise exception 'HOLD_NOT_FOUND'; end if;

  if p_mode = 'REFUND' then
    update public.point_wallets set available = available + v_amount, held = held - v_amount, updated_at = now()
    where user_id = v_buyer;
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_buyer, p_order, 'REFUND', v_amount, -v_amount, p_note, p_actor);
  elsif p_mode = 'PAYOUT' then
    update public.point_wallets set held = held - v_amount, updated_at = now() where user_id = v_buyer;
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_buyer, p_order, 'SPEND', 0, -v_amount, p_note, p_actor);
    update public.point_wallets set available = available + v_amount, updated_at = now() where user_id = v_helper;
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_helper, p_order, 'EARN', v_amount, 0, p_note, p_actor);
  else
    raise exception 'INVALID_SETTLE_MODE';
  end if;
end $$;

-- Run 停止接單後，若沒有尚未結案的訂單即正式結束：封存聊天室並解除 Helper 限制。
create function public.campusbuy_try_end_run(p_run uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_done int;
begin
  select status into v_status from public.runs where id = p_run for update;
  if v_status not in ('CLOSED', 'PURCHASING', 'READY') then return; end if;
  if exists (select 1 from public.orders where run_id = p_run
             and status in ('JOINED', 'PURCHASING', 'READY', 'DISPUTED')) then
    return;
  end if;

  select count(*) into v_done from public.orders where run_id = p_run and status in ('COMPLETED', 'RESOLVED');
  update public.runs
  set status = case when v_done > 0 then 'COMPLETED' else 'CANCELLED' end, ended_at = now(), updated_at = now()
  where id = p_run;
  delete from public.active_participations where run_id = p_run and role = 'HELPER';
  perform public.campusbuy_post_system(p_run, case when v_done > 0
    then '所有訂單均已結案，代買團結束，聊天室已封存為唯讀。'
    else '沒有進行中的訂單，代買團已結束。' end);
end $$;

create function public.campusbuy_validate_run(
  p_restaurant_id uuid, p_pickup_location_id uuid, p_max_orders int,
  p_order_deadline timestamptz, p_pickup_time timestamptz, p_notes text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and is_active) then
    raise exception 'RESTAURANT_NOT_FOUND';
  end if;
  if not exists (select 1 from public.pickup_locations where id = p_pickup_location_id and is_active) then
    raise exception 'PICKUP_LOCATION_NOT_FOUND';
  end if;
  if p_max_orders is null or p_max_orders < 1 or p_max_orders > public.campusbuy_setting_int('max_orders_per_run') then
    raise exception 'MAX_ORDERS_INVALID';
  end if;
  if p_order_deadline is null or p_order_deadline <= now() then raise exception 'DEADLINE_IN_PAST'; end if;
  if p_pickup_time is null or p_pickup_time <= p_order_deadline then raise exception 'PICKUP_BEFORE_DEADLINE'; end if;
  if char_length(coalesce(p_notes, '')) > 200 then raise exception 'NOTES_TOO_LONG'; end if;
end $$;

-- ════════════════ Helper：開團與管理 ════════════════

create function public.create_run(
  p_restaurant_id uuid, p_pickup_location_id uuid, p_max_orders int,
  p_order_deadline timestamptz, p_pickup_time timestamptz, p_notes text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run uuid;
begin
  if exists (select 1 from public.active_participations where user_id = v_uid) then
    raise exception 'ALREADY_PARTICIPATING';
  end if;
  perform public.campusbuy_validate_run(p_restaurant_id, p_pickup_location_id, p_max_orders,
    p_order_deadline, p_pickup_time, p_notes);

  insert into public.runs (helper_id, restaurant_id, pickup_location_id, max_orders, order_deadline, pickup_time, notes)
  values (v_uid, p_restaurant_id, p_pickup_location_id, p_max_orders, p_order_deadline, p_pickup_time, btrim(coalesce(p_notes, '')))
  returning id into v_run;

  begin
    insert into public.active_participations (user_id, run_id, role) values (v_uid, v_run, 'HELPER');
  exception when unique_violation then
    raise exception 'ALREADY_PARTICIPATING';
  end;

  perform public.campusbuy_post_system(v_run, '代買團已發布，等待同學加入。');
  return v_run;
end $$;

-- 尚未有 Buyer 加入時才可修改開團條件
create function public.update_run(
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
  perform public.campusbuy_validate_run(p_restaurant_id, p_pickup_location_id, p_max_orders,
    p_order_deadline, p_pickup_time, p_notes);
  update public.runs set restaurant_id = p_restaurant_id, pickup_location_id = p_pickup_location_id,
    max_orders = p_max_orders, order_deadline = p_order_deadline, pickup_time = p_pickup_time,
    notes = btrim(coalesce(p_notes, '')), updated_at = now()
  where id = p_run_id;
  perform public.campusbuy_post_system(p_run_id, 'Helper 已更新開團條件。');
end $$;

create function public.close_run(p_run_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  if v_run.status <> 'OPEN' then raise exception 'RUN_NOT_OPEN'; end if;
  update public.runs set status = 'CLOSED', closed_at = now(), updated_at = now() where id = p_run_id;
  perform public.campusbuy_post_system(p_run_id, 'Helper 已停止接單。');
  perform public.campusbuy_try_end_run(p_run_id);
end $$;

create function public.start_purchasing(p_run_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  if v_run.status not in ('OPEN', 'CLOSED') then raise exception 'INVALID_RUN_STATUS'; end if;
  if not exists (select 1 from public.orders where run_id = p_run_id and status = 'JOINED') then
    raise exception 'NO_ORDERS';
  end if;
  update public.runs set status = 'PURCHASING', closed_at = coalesce(closed_at, now()), updated_at = now()
  where id = p_run_id;
  update public.orders set status = 'PURCHASING', updated_at = now() where run_id = p_run_id and status = 'JOINED';
  perform public.campusbuy_post_system(p_run_id, 'Helper 開始購餐，訂單內容已鎖定。');
end $$;

create function public.mark_ready(p_run_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_location text;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  if v_run.status <> 'PURCHASING' then raise exception 'INVALID_RUN_STATUS'; end if;
  update public.runs set status = 'READY', updated_at = now() where id = p_run_id;
  update public.orders set status = 'READY', updated_at = now() where run_id = p_run_id and status = 'PURCHASING';
  select name into v_location from public.pickup_locations where id = v_run.pickup_location_id;
  perform public.campusbuy_post_system(p_run_id, '餐點已買好，請到「' || v_location || '」取餐，並向 Helper 出示驗證碼。');
end $$;

-- Helper 購餐前取消整團：取消所有未完成訂單並退點
create function public.cancel_run(p_run_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order record;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  if v_run.status not in ('OPEN', 'CLOSED') then raise exception 'CANCEL_NOT_ALLOWED'; end if;
  if exists (select 1 from public.orders where run_id = p_run_id and status = 'DISPUTED') then
    raise exception 'RUN_HAS_DISPUTES';
  end if;

  for v_order in select id, buyer_id from public.orders where run_id = p_run_id and status = 'JOINED' for update loop
    update public.orders set status = 'CANCELLED', ended_at = now(), updated_at = now() where id = v_order.id;
    perform public.campusbuy_settle_order(v_order.id, 'REFUND', v_uid, 'Helper 取消代買團，退回預扣點數');
    delete from public.active_participations where user_id = v_order.buyer_id and order_id = v_order.id;
  end loop;

  update public.runs set status = 'CANCELLED', ended_at = now(), updated_at = now() where id = p_run_id;
  delete from public.active_participations where run_id = p_run_id and role = 'HELPER';
  perform public.campusbuy_post_system(p_run_id, 'Helper 已取消代買團，所有預扣點數已退回。');
end $$;

-- ════════════════ Buyer：加入與訂單 ════════════════

create function public.join_run(p_run_id uuid, p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_cost int := public.campusbuy_setting_int('join_cost_points');
  v_count int;
  v_order uuid;
begin
  -- 鎖住 Run，讓同時搶最後名額的請求依序執行
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id = v_uid then raise exception 'CANNOT_JOIN_OWN_RUN'; end if;
  if v_run.status <> 'OPEN' or v_run.order_deadline <= now() then raise exception 'RUN_NOT_OPEN'; end if;
  if exists (select 1 from public.active_participations where user_id = v_uid) then
    raise exception 'ALREADY_PARTICIPATING';
  end if;

  select count(*) into v_count from public.orders where run_id = p_run_id and status <> 'CANCELLED';
  if v_count >= v_run.max_orders then raise exception 'RUN_FULL'; end if;

  update public.point_wallets set available = available - v_cost, held = held + v_cost, updated_at = now()
  where user_id = v_uid and available >= v_cost;
  if not found then raise exception 'INSUFFICIENT_POINTS'; end if;

  insert into public.orders (run_id, buyer_id) values (p_run_id, v_uid) returning id into v_order;
  perform public.campusbuy_replace_items(v_order, p_items);
  insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
  values (v_uid, v_order, 'HOLD', -v_cost, v_cost, '加入代買團預扣', v_uid);

  begin
    insert into public.active_participations (user_id, run_id, role, order_id) values (v_uid, p_run_id, 'BUYER', v_order);
  exception when unique_violation then
    raise exception 'ALREADY_PARTICIPATING';
  end;

  insert into public.pickup_verifications (order_id, code) values (v_order, public.campusbuy_new_code());
  perform public.campusbuy_post_system(p_run_id, public.campusbuy_display_name(v_uid) || ' 加入了代買團。');
  return v_order;
end $$;

create function public.update_order(p_order_id uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order public.orders%rowtype;
begin
  select r.* into v_run from public.runs r join public.orders o on o.run_id = r.id where o.id = p_order_id for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.buyer_id <> v_uid then raise exception 'NOT_ORDER_OWNER'; end if;
  if v_order.status <> 'JOINED' or v_run.status <> 'OPEN' or v_run.order_deadline <= now() then
    raise exception 'ORDER_LOCKED';
  end if;
  perform public.campusbuy_replace_items(p_order_id, p_items);
  update public.orders set updated_at = now() where id = p_order_id;
  perform public.campusbuy_post_system(v_run.id, public.campusbuy_display_name(v_uid) || ' 修改了購餐需求。');
end $$;

create function public.cancel_order(p_order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order public.orders%rowtype;
begin
  select r.* into v_run from public.runs r join public.orders o on o.run_id = r.id where o.id = p_order_id for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.buyer_id <> v_uid then raise exception 'NOT_ORDER_OWNER'; end if;
  if v_order.status <> 'JOINED' or v_run.status <> 'OPEN' or v_run.order_deadline <= now() then
    raise exception 'CANCEL_NOT_ALLOWED';
  end if;

  update public.orders set status = 'CANCELLED', ended_at = now(), updated_at = now() where id = p_order_id;
  perform public.campusbuy_settle_order(p_order_id, 'REFUND', v_uid, 'Buyer 取消訂單，退回預扣點數');
  delete from public.active_participations where user_id = v_uid and order_id = p_order_id;
  perform public.campusbuy_post_system(v_run.id, public.campusbuy_display_name(v_uid) || ' 取消訂單並退出代買團。');
end $$;

create function public.get_pickup_code(p_order_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_code text;
begin
  select v.code into v_code
  from public.pickup_verifications v join public.orders o on o.id = v.order_id
  where v.order_id = p_order_id and o.buyer_id = v_uid
    and o.status in ('JOINED', 'PURCHASING', 'READY') and v.used_at is null;
  if v_code is null then raise exception 'CODE_UNAVAILABLE'; end if;
  return v_code;
end $$;

-- ════════════════ 交貨驗證 ════════════════

create function public.verify_pickup(p_order_id uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order public.orders%rowtype;
  v_ver public.pickup_verifications%rowtype;
  v_max int := public.campusbuy_setting_int('verify_max_attempts');
  v_failed int;
  v_lock timestamptz;
begin
  select r.* into v_run from public.runs r join public.orders o on o.run_id = r.id where o.id = p_order_id for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  select * into v_ver from public.pickup_verifications where order_id = p_order_id for update;
  if v_ver.used_at is not null or v_order.status = 'COMPLETED' then raise exception 'ALREADY_VERIFIED'; end if;
  if v_order.status <> 'READY' then raise exception 'ORDER_NOT_READY'; end if;

  if v_ver.locked_until is not null and v_ver.locked_until > now() then
    return jsonb_build_object('ok', false, 'locked_until', v_ver.locked_until, 'remaining_attempts', 0);
  end if;

  -- 錯誤驗證只更新嘗試次數，不改變訂單及點數（函式正常返回，這筆更新才會保留）
  if p_code is distinct from v_ver.code then
    v_failed := v_ver.failed_attempts + 1;
    if v_failed >= v_max then
      v_lock := now() + make_interval(mins => public.campusbuy_setting_int('verify_lock_minutes'));
      update public.pickup_verifications set failed_attempts = 0, locked_until = v_lock where order_id = p_order_id;
      return jsonb_build_object('ok', false, 'locked_until', v_lock, 'remaining_attempts', 0);
    end if;
    update public.pickup_verifications set failed_attempts = v_failed, locked_until = null where order_id = p_order_id;
    return jsonb_build_object('ok', false, 'remaining_attempts', v_max - v_failed);
  end if;

  -- 同一交易內：核銷驗證碼 → 完成訂單 → 轉移點數 → 解除 Buyer 限制 → 判斷 Run 結案
  update public.pickup_verifications set used_at = now(), failed_attempts = 0 where order_id = p_order_id;
  update public.orders set status = 'COMPLETED', ended_at = now(), updated_at = now() where id = p_order_id;
  perform public.campusbuy_settle_order(p_order_id, 'PAYOUT', v_uid, '交貨驗證成功');
  delete from public.active_participations where user_id = v_order.buyer_id and order_id = p_order_id;
  perform public.campusbuy_post_system(v_run.id, public.campusbuy_display_name(v_order.buyer_id) || ' 已完成取餐。');
  perform public.campusbuy_try_end_run(v_run.id);
  return jsonb_build_object('ok', true);
end $$;

-- ════════════════ 異常處理 ════════════════

create function public.report_dispute(p_order_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order public.orders%rowtype;
  v_id uuid;
begin
  select r.* into v_run from public.runs r join public.orders o on o.run_id = r.id where o.id = p_order_id for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if v_uid not in (v_order.buyer_id, v_run.helper_id) then raise exception 'NOT_ORDER_PARTY'; end if;
  if v_order.status not in ('JOINED', 'PURCHASING', 'READY') then raise exception 'DISPUTE_NOT_ALLOWED'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'REASON_REQUIRED'; end if;

  update public.orders set status = 'DISPUTED', updated_at = now() where id = p_order_id;
  insert into public.disputes (order_id, run_id, reporter_id, reason)
  values (p_order_id, v_run.id, v_uid, left(btrim(p_reason), 300)) returning id into v_id;
  perform public.campusbuy_post_system(v_run.id,
    public.campusbuy_display_name(v_order.buyer_id) || ' 的訂單已回報交易問題，點數暫時凍結，等待管理者處理。');
  return v_id;
end $$;

-- 管理者結案：只能透過此函式，不直接修改點數餘額
create function public.resolve_dispute(p_dispute_id uuid, p_resolution text, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_dispute public.disputes%rowtype;
  v_order public.orders%rowtype;
begin
  if not exists (select 1 from public.app_admins where user_id = v_uid) then raise exception 'NOT_ADMIN'; end if;
  if p_resolution not in ('REFUND_BUYER', 'PAY_HELPER') then raise exception 'INVALID_RESOLUTION'; end if;

  select * into v_dispute from public.disputes where id = p_dispute_id;
  if not found or v_dispute.status <> 'OPEN' then raise exception 'DISPUTE_NOT_FOUND'; end if;
  perform 1 from public.runs where id = v_dispute.run_id for update;
  select * into v_order from public.orders where id = v_dispute.order_id for update;
  select * into v_dispute from public.disputes where id = p_dispute_id for update;
  if v_dispute.status <> 'OPEN' or v_order.status <> 'DISPUTED' then raise exception 'DISPUTE_NOT_FOUND'; end if;

  perform public.campusbuy_settle_order(v_order.id,
    case p_resolution when 'REFUND_BUYER' then 'REFUND' else 'PAYOUT' end, v_uid,
    '管理者結案：' || coalesce(nullif(btrim(p_note), ''), case p_resolution when 'REFUND_BUYER' then '退回 Buyer' else '發放給 Helper' end));
  update public.orders set status = 'RESOLVED', ended_at = now(), updated_at = now() where id = v_order.id;
  update public.disputes set status = 'RESOLVED', resolution = p_resolution, resolution_note = btrim(coalesce(p_note, '')),
    resolved_by = v_uid, resolved_at = now()
  where id = p_dispute_id;
  delete from public.active_participations where user_id = v_order.buyer_id and order_id = v_order.id;
  perform public.campusbuy_post_system(v_order.run_id, '管理者已處理 ' || public.campusbuy_display_name(v_order.buyer_id) ||
    ' 的異常訂單（' || case p_resolution when 'REFUND_BUYER' then '點數退回 Buyer' else '點數發放給 Helper' end || '）。');
  perform public.campusbuy_try_end_run(v_order.run_id);
end $$;

-- 以後端時間處理截止與逾時。由 pg_cron 每分鐘執行；前端也會在讀取資料前呼叫一次作為備援。
create function public.expire_runs()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_timeout int := public.campusbuy_setting_int('pickup_timeout_minutes');
  v_row record;
  v_closed int := 0;
  v_disputed int := 0;
begin
  for v_row in select id from public.runs where status = 'OPEN' and order_deadline <= now() for update skip locked loop
    update public.runs set status = 'CLOSED', closed_at = now(), updated_at = now() where id = v_row.id;
    perform public.campusbuy_post_system(v_row.id, '已到收單截止時間，停止接單。');
    perform public.campusbuy_try_end_run(v_row.id);
    v_closed := v_closed + 1;
  end loop;

  for v_row in
    select o.id, o.run_id, o.buyer_id from public.orders o join public.runs r on r.id = o.run_id
    where o.status in ('JOINED', 'PURCHASING', 'READY')
      and r.pickup_time + make_interval(mins => v_timeout) <= now()
    for update of o skip locked
  loop
    update public.orders set status = 'DISPUTED', updated_at = now() where id = v_row.id;
    insert into public.disputes (order_id, run_id, reporter_id, reason)
    values (v_row.id, v_row.run_id, null, '超過取餐時間 ' || v_timeout || ' 分鐘仍未完成，系統自動轉為異常。')
    on conflict do nothing;
    perform public.campusbuy_post_system(v_row.run_id,
      public.campusbuy_display_name(v_row.buyer_id) || ' 的訂單已超過取餐時間，轉為異常待處理。');
    v_disputed := v_disputed + 1;
  end loop;

  return jsonb_build_object('closed_runs', v_closed, 'disputed_orders', v_disputed);
end $$;

-- ════════════════ 聊天室 ════════════════

create function public.campusbuy_can_write_chat(p_run uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.runs r where r.id = p_run and r.status not in ('COMPLETED', 'CANCELLED')
      and (r.helper_id = p_user or exists (
        select 1 from public.orders o where o.run_id = r.id and o.buyer_id = p_user
          and o.status in ('JOINED', 'PURCHASING', 'READY', 'DISPUTED'))))
$$;

create function public.send_message(p_run_id uuid, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_id bigint;
begin
  if char_length(v_body) = 0 or char_length(v_body) > 500 then raise exception 'MESSAGE_INVALID'; end if;
  if not public.campusbuy_can_write_chat(p_run_id, v_uid) then
    if public.campusbuy_is_run_member(p_run_id) then raise exception 'CHAT_READ_ONLY'; end if;
    raise exception 'NOT_RUN_MEMBER';
  end if;
  insert into public.messages (run_id, sender_id, kind, body) values (p_run_id, v_uid, 'TEXT', v_body) returning id into v_id;
  return v_id;
end $$;

create function public.list_messages(p_run_id uuid, p_after_id bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.campusbuy_require_uid();
  if not public.campusbuy_is_run_member(p_run_id) then raise exception 'NOT_RUN_MEMBER'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'run_id', m.run_id, 'sender_id', m.sender_id, 'kind', m.kind,
      'body', m.body, 'created_at', m.created_at,
      'sender_name', case when m.sender_id is null then null else public.campusbuy_display_name(m.sender_id) end)
      order by m.id)
    from (select * from public.messages where run_id = p_run_id and id > coalesce(p_after_id, 0) order by id limit 500) m
  ), '[]'::jsonb);
end $$;

-- ════════════════ 讀取 ════════════════

create function public.campusbuy_run_json(p_run uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'max_orders', r.max_orders, 'order_deadline', r.order_deadline,
    'pickup_time', r.pickup_time, 'notes', r.notes, 'created_at', r.created_at, 'closed_at', r.closed_at, 'ended_at', r.ended_at,
    'restaurant', jsonb_build_object('id', s.id, 'name', s.name, 'category', s.category, 'address', s.address,
      'description', s.description, 'lat', s.lat, 'lng', s.lng),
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

create function public.campusbuy_order_json(p_order uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'run_id', o.run_id, 'status', o.status, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'ended_at', o.ended_at,
    'buyer', jsonb_build_object('id', o.buyer_id, 'name', public.campusbuy_display_name(o.buyer_id)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'note', i.note) order by i.id)
                       from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'dispute', (select jsonb_build_object('id', d.id, 'status', d.status, 'reason', d.reason, 'resolution', d.resolution,
                  'resolution_note', d.resolution_note, 'created_at', d.created_at, 'resolved_at', d.resolved_at)
                from public.disputes d where d.order_id = o.id order by d.created_at desc limit 1))
  from public.orders o where o.id = p_order
$$;

create function public.list_open_runs()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.campusbuy_run_json(r.id) order by r.order_deadline), '[]'::jsonb)
  from public.runs r where r.status = 'OPEN' and r.order_deadline > now()
$$;

create function public.get_run_detail(p_run_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_is_helper boolean;
  v_my_order uuid;
  v_my_status text;
begin
  select * into v_run from public.runs where id = p_run_id;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  v_is_helper := v_run.helper_id = v_uid;
  select id, status into v_my_order, v_my_status from public.orders
  where run_id = p_run_id and buyer_id = v_uid order by (status = 'CANCELLED'), created_at desc limit 1;
  if not v_is_helper and v_my_order is null and v_run.status <> 'OPEN' then raise exception 'RUN_NOT_FOUND'; end if;

  return jsonb_build_object(
    'run', public.campusbuy_run_json(p_run_id),
    'viewer_role', case when v_is_helper then 'HELPER' when v_my_order is not null then 'BUYER' end,
    'orders', case when v_is_helper then coalesce((select jsonb_agg(public.campusbuy_order_json(o.id) order by o.created_at)
                                                   from public.orders o where o.run_id = p_run_id), '[]'::jsonb)
              else '[]'::jsonb end,
    'my_order', case when v_my_order is not null then public.campusbuy_order_json(v_my_order) end,
    'members', (select jsonb_agg(m order by m ->> 'role' desc) from (
        select jsonb_build_object('id', v_run.helper_id, 'name', public.campusbuy_display_name(v_run.helper_id), 'role', 'HELPER') m
        union all
        select jsonb_build_object('id', o.buyer_id, 'name', public.campusbuy_display_name(o.buyer_id), 'role', 'BUYER')
        from public.orders o where o.run_id = p_run_id and o.status <> 'CANCELLED') x),
    'can_chat_read', public.campusbuy_is_run_member(p_run_id),
    'can_chat_write', public.campusbuy_can_write_chat(p_run_id, v_uid));
end $$;

create function public.get_my_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_part public.active_participations%rowtype;
begin
  select * into v_part from public.active_participations where user_id = v_uid;
  return jsonb_build_object(
    'wallet', (select jsonb_build_object('available', w.available, 'held', w.held) from public.point_wallets w where w.user_id = v_uid),
    'participation', case when v_part.user_id is null then null else jsonb_build_object(
      'role', v_part.role, 'run_id', v_part.run_id, 'order_id', v_part.order_id,
      'run_status', (select status from public.runs where id = v_part.run_id),
      'order_status', (select status from public.orders where id = v_part.order_id),
      'restaurant_name', (select s.name from public.runs r join public.restaurants s on s.id = r.restaurant_id where r.id = v_part.run_id))
    end,
    'is_admin', exists (select 1 from public.app_admins where user_id = v_uid),
    'settings', (select jsonb_object_agg(key, value) from public.system_settings));
end $$;

create function public.list_my_history()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'as_helper', coalesce((select jsonb_agg(public.campusbuy_run_json(r.id) order by r.created_at desc)
                           from (select id, created_at from public.runs where helper_id = auth.uid() order by created_at desc limit 50) r), '[]'::jsonb),
    'as_buyer', coalesce((select jsonb_agg(public.campusbuy_order_json(o.id) || jsonb_build_object('run', public.campusbuy_run_json(o.run_id))
                                           order by o.created_at desc)
                          from (select id, run_id, created_at from public.orders where buyer_id = auth.uid() order by created_at desc limit 50) o), '[]'::jsonb))
$$;

create function public.list_open_disputes()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := public.campusbuy_require_uid();
begin
  if not exists (select 1 from public.app_admins where user_id = v_uid) then raise exception 'NOT_ADMIN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'reason', d.reason, 'created_at', d.created_at,
      'reporter_name', case when d.reporter_id is null then '系統' else public.campusbuy_display_name(d.reporter_id) end,
      'order', public.campusbuy_order_json(d.order_id), 'run', public.campusbuy_run_json(d.run_id)) order by d.created_at)
    from public.disputes d where d.status = 'OPEN'), '[]'::jsonb);
end $$;

-- ════════════════ 權限 ════════════════

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'campusbuy\_%' or p.proname in (
      'create_run','update_run','close_run','start_purchasing','mark_ready','cancel_run','join_run','update_order',
      'cancel_order','get_pickup_code','verify_pickup','report_dispute','resolve_dispute','expire_runs','send_message',
      'list_messages','list_open_runs','get_run_detail','get_my_status','list_my_history','list_open_disputes'))
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname like 'campusbuy\_%' and f.proname <> 'campusbuy_is_run_member' then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ════════════════ 排程（需先在 Dashboard 啟用 pg_cron） ════════════════
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('campusbuy-expire-runs', '* * * * *', 'select public.expire_runs()');
  end if;
end $$;

commit;
