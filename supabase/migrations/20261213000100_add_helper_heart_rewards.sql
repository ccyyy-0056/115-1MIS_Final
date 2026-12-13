begin;

update public.system_settings
set description = case key
  when 'initial_points' then '新帳號預設發放的愛心'
  when 'join_cost_points' then 'Buyer 加入代買團預扣的愛心'
  else description
end
where key in ('initial_points', 'join_cost_points');

alter table public.point_wallets
  add column helper_progress int not null default 0 check (helper_progress between 0 and 2),
  add column daily_earned_hearts int not null default 0 check (daily_earned_hearts >= 0),
  add column daily_earned_on date not null default current_date;

create table public.helper_buyer_heart_contributions (
  order_id uuid primary key references public.orders (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  helper_id uuid not null references public.profiles (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  completed_at timestamptz not null default now()
);
alter table public.helper_buyer_heart_contributions enable row level security;
revoke all privileges on table public.helper_buyer_heart_contributions from public, anon, authenticated;

create function public.campusbuy_award_helper_heart(p_order uuid, p_actor uuid, p_note text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer uuid;
  v_helper uuid;
  v_run uuid;
  v_wallet public.point_wallets%rowtype;
  v_today date := (now() at time zone 'Asia/Taipei')::date;
  v_earned int := 0;
  v_contribution uuid;
begin
  select o.buyer_id, o.run_id, r.helper_id
  into v_buyer, v_run, v_helper
  from public.orders o
  join public.runs r on r.id = o.run_id
  where o.id = p_order;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select * into v_wallet
  from public.point_wallets
  where user_id = v_helper
  for update;
  if not found then raise exception 'WALLET_NOT_FOUND'; end if;

  insert into public.helper_buyer_heart_contributions (order_id, run_id, helper_id, buyer_id)
  values (p_order, v_run, v_helper, v_buyer)
  on conflict (order_id) do nothing
  returning order_id into v_contribution;
  if not found then return 0; end if;

  v_wallet.helper_progress := v_wallet.helper_progress + 1;
  if v_wallet.helper_progress >= 3 then
    v_wallet.helper_progress := v_wallet.helper_progress - 3;
    v_earned := 1;
  end if;

  update public.point_wallets
  set helper_progress = v_wallet.helper_progress,
      available = available + v_earned,
      daily_earned_hearts = case
        when daily_earned_on = v_today then daily_earned_hearts + v_earned
        else v_earned
      end,
      daily_earned_on = v_today,
      updated_at = now()
  where user_id = v_helper;

  if v_earned > 0 then
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_helper, p_order, 'EARN', v_earned, 0, p_note, p_actor);
  end if;

  return v_earned;
end;
$$;
revoke all on function public.campusbuy_award_helper_heart(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.campusbuy_settle_order(p_order uuid, p_mode text, p_actor uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer uuid;
  v_amount int;
begin
  select o.buyer_id into v_buyer
  from public.orders o
  where o.id = p_order;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select -delta_available into v_amount
  from public.point_transactions
  where order_id = p_order and user_id = v_buyer and kind = 'HOLD';
  if v_amount is null then raise exception 'HOLD_NOT_FOUND'; end if;

  if p_mode = 'REFUND' then
    update public.point_wallets
    set available = available + v_amount, held = held - v_amount, updated_at = now()
    where user_id = v_buyer;
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_buyer, p_order, 'REFUND', v_amount, -v_amount, p_note, p_actor);
  elsif p_mode = 'PAYOUT' then
    update public.point_wallets
    set held = held - v_amount, updated_at = now()
    where user_id = v_buyer;
    insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
    values (v_buyer, p_order, 'SPEND', 0, -v_amount, p_note, p_actor);
    perform public.campusbuy_award_helper_heart(
      p_order, p_actor, '累計完成 3 筆代買訂單，獲得 1 顆愛心'
    );
  else
    raise exception 'INVALID_SETTLE_MODE';
  end if;
end;
$$;
revoke all on function public.campusbuy_settle_order(uuid, text, uuid, text) from public, anon, authenticated;

create or replace function public.verify_pickup(p_order_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_order public.orders%rowtype;
  v_ver public.pickup_verifications%rowtype;
  v_max int := public.campusbuy_setting_int('verify_max_attempts');
  v_failed int;
  v_lock timestamptz;
  v_earned int := 0;
  v_contribution_counted boolean := false;
  v_progress int := 0;
begin
  select r.* into v_run
  from public.runs r
  join public.orders o on o.run_id = r.id
  where o.id = p_order_id
  for update of r;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_run.helper_id <> v_uid then raise exception 'NOT_RUN_HELPER'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  select * into v_ver from public.pickup_verifications where order_id = p_order_id for update;
  if v_ver.used_at is not null or v_order.status = 'COMPLETED' then raise exception 'ALREADY_VERIFIED'; end if;
  if v_order.status <> 'READY' then raise exception 'ORDER_NOT_READY'; end if;

  if v_ver.locked_until is not null and v_ver.locked_until > now() then
    return jsonb_build_object('ok', false, 'locked_until', v_ver.locked_until, 'remaining_attempts', 0);
  end if;

  if p_code is distinct from v_ver.code then
    v_failed := v_ver.failed_attempts + 1;
    if v_failed >= v_max then
      v_lock := now() + make_interval(mins => public.campusbuy_setting_int('verify_lock_minutes'));
      update public.pickup_verifications
      set failed_attempts = 0, locked_until = v_lock
      where order_id = p_order_id;
      return jsonb_build_object('ok', false, 'locked_until', v_lock, 'remaining_attempts', 0);
    end if;
    update public.pickup_verifications
    set failed_attempts = v_failed, locked_until = null
    where order_id = p_order_id;
    return jsonb_build_object('ok', false, 'remaining_attempts', v_max - v_failed);
  end if;

  update public.pickup_verifications
  set used_at = now(), failed_attempts = 0
  where order_id = p_order_id;
  update public.orders
  set status = 'COMPLETED', ended_at = now(), updated_at = now()
  where id = p_order_id;
  perform public.campusbuy_settle_order(p_order_id, 'PAYOUT', v_uid, '交貨驗證成功');
  select case when exists (
    select 1 from public.point_transactions
    where order_id = p_order_id and user_id = v_run.helper_id and kind = 'EARN'
  ) then 1 else 0 end into v_earned;
  select exists (
    select 1 from public.helper_buyer_heart_contributions where order_id = p_order_id
  ) into v_contribution_counted;
  select helper_progress into v_progress
  from public.point_wallets where user_id = v_run.helper_id;

  delete from public.active_participations where user_id = v_order.buyer_id and order_id = p_order_id;
  perform public.campusbuy_post_system(
    v_run.id,
    public.campusbuy_display_name(v_order.buyer_id) || ' 已完成取餐。' ||
      case when v_earned > 0 then 'Helper 累計完成 3 筆代買訂單，獲得 1 顆愛心。' else '' end
  );
  perform public.campusbuy_try_end_run(v_run.id);
  return jsonb_build_object(
    'ok', true,
    'earned_hearts', v_earned,
    'contribution_counted', v_contribution_counted,
    'helper_progress', v_progress
  );
end;
$$;
grant execute on function public.verify_pickup(uuid, text) to authenticated;

create or replace function public.join_run(p_run_id uuid, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_run public.runs%rowtype;
  v_cost int := public.campusbuy_setting_int('join_cost_points');
  v_count int;
  v_order uuid;
begin
  select * into v_run from public.runs where id = p_run_id for update;
  if not found then raise exception 'RUN_NOT_FOUND'; end if;
  if v_run.helper_id = v_uid then raise exception 'CANNOT_JOIN_OWN_RUN'; end if;
  if v_run.status <> 'OPEN' or v_run.order_deadline <= now() then raise exception 'RUN_NOT_OPEN'; end if;
  if exists (select 1 from public.active_participations where user_id = v_uid) then
    raise exception 'ALREADY_PARTICIPATING';
  end if;

  select count(*) into v_count from public.orders where run_id = p_run_id and status <> 'CANCELLED';
  if v_count >= v_run.max_orders then raise exception 'RUN_FULL'; end if;

  update public.point_wallets
  set available = available - v_cost, held = held + v_cost, updated_at = now()
  where user_id = v_uid and available > 0 and available >= v_cost;
  if not found then raise exception 'INSUFFICIENT_POINTS'; end if;

  insert into public.orders (run_id, buyer_id) values (p_run_id, v_uid) returning id into v_order;
  perform public.campusbuy_replace_items(v_order, p_items);
  insert into public.point_transactions (user_id, order_id, kind, delta_available, delta_held, note, created_by)
  values (v_uid, v_order, 'HOLD', -v_cost, v_cost, '加入代買團預扣', v_uid);

  begin
    insert into public.active_participations (user_id, run_id, role, order_id)
    values (v_uid, p_run_id, 'BUYER', v_order);
  exception when unique_violation then
    raise exception 'ALREADY_PARTICIPATING';
  end;

  insert into public.pickup_verifications (order_id, code)
  values (v_order, public.campusbuy_new_code());
  perform public.campusbuy_post_system(p_run_id, public.campusbuy_display_name(v_uid) || ' 加入了代買團。');
  return v_order;
end;
$$;
grant execute on function public.join_run(uuid, jsonb) to authenticated;

create or replace function public.get_my_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.campusbuy_require_uid();
  v_part public.active_participations%rowtype;
  v_today date := (now() at time zone 'Asia/Taipei')::date;
begin
  select * into v_part from public.active_participations where user_id = v_uid;
  return jsonb_build_object(
    'wallet', (
      select jsonb_build_object(
        'available', w.available,
        'hearts', w.available,
        'held', w.held,
        'helper_progress', w.helper_progress,
        'daily_earned_hearts', case when w.daily_earned_on = v_today then w.daily_earned_hearts else 0 end
      )
      from public.point_wallets w where w.user_id = v_uid
    ),
    'participation', case when v_part.user_id is null then null else jsonb_build_object(
      'role', v_part.role, 'run_id', v_part.run_id, 'order_id', v_part.order_id,
      'run_status', (select status from public.runs where id = v_part.run_id),
      'order_status', (select status from public.orders where id = v_part.order_id),
      'restaurant_name', (select s.name from public.runs r join public.restaurants s on s.id = r.restaurant_id where r.id = v_part.run_id))
    end,
    'is_admin', exists (select 1 from public.app_admins where user_id = v_uid),
    'settings', (select jsonb_object_agg(key, value) from public.system_settings)
  );
end;
$$;
grant execute on function public.get_my_status() to authenticated;

create or replace function public.list_open_runs()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      public.campusbuy_run_json(r.id)
      order by case when coalesce(w.available, 0) = 0 then 0 else 1 end, r.order_deadline
    ),
    '[]'::jsonb
  )
  from public.runs r
  left join public.point_wallets w on w.user_id = r.helper_id
  where r.status = 'OPEN' and r.order_deadline > now()
$$;
grant execute on function public.list_open_runs() to authenticated;

commit;
