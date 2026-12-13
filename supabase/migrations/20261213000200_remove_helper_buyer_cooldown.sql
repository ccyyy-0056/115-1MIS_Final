begin;

drop index if exists public.helper_buyer_heart_cooldown_idx;

create or replace function public.campusbuy_award_helper_heart(p_order uuid, p_actor uuid, p_note text)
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

commit;
