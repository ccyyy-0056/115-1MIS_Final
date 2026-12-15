-- CampusBuy：店名多語系＋單一裝置登入
-- 前置：已套用 20261213000200_remove_helper_buyer_cooldown.sql 之前的所有 migration。
-- 部署順序：先讓新版前端上線（會在登入時呼叫 claim_session），再執行本檔；
--           否則舊版前端登入的新裝置會被視為「已被其他裝置取代」。

begin;

-- ════════════════ 一、店名多語系 ════════════════
-- name_translations 例：{"en": "Yunnan Kitchen", "ko": "윈난 키친", "ja": "雲南キッチン"}
-- 前端在非中文介面顯示為「外文店名／中文店名」，沒有該語言時只顯示中文店名。

alter table public.restaurants
  add column name_translations jsonb not null default '{}'::jsonb
  check (jsonb_typeof(name_translations) = 'object');

-- 只保留 en / ko / ja，去除空白，每個最多 80 字
create function public.campusbuy_clean_name_translations(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  from (
    select key as k, left(btrim(value), 80) as v
    from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end)
    where key in ('en', 'ko', 'ja') and btrim(value) <> ''
  ) t
$$;
revoke all on function public.campusbuy_clean_name_translations(jsonb) from public, anon, authenticated;

-- 補全現有 6 家店的外文店名（管理者之後可在「店家管理」修改）
update public.restaurants r set name_translations = t.tr
from (values
  ('33333333-0000-4000-8000-000000000001'::uuid, '{"en": "Chicken Rice House", "ko": "닭고기 본가", "ja": "鶏肉本家"}'::jsonb),
  ('33333333-0000-4000-8000-000000000002'::uuid, '{"en": "Yunnan Kitchen", "ko": "윈난 키친", "ja": "雲南キッチン"}'::jsonb),
  ('33333333-0000-4000-8000-000000000003'::uuid, '{"en": "Hei Kee Hong Kong BBQ", "ko": "희기 홍콩식 바비큐", "ja": "喜記 香港式焼味"}'::jsonb),
  ('33333333-0000-4000-8000-000000000004'::uuid, '{"en": "BonBox", "ko": "본박스", "ja": "BonBox"}'::jsonb),
  ('33333333-0000-4000-8000-000000000005'::uuid, '{"en": "Jen Mei Noodle Shop", "ko": "전메이 국수집", "ja": "珍妹麺店"}'::jsonb),
  ('33333333-0000-4000-8000-000000000006'::uuid, '{"en": "Shi Ding Goose", "ko": "스딩 거위요리", "ja": "食鼎 ガチョウ料理"}'::jsonb)
) as t(id, tr)
where r.id = t.id and r.name_translations = '{}'::jsonb;

-- 代買團資料帶出外文店名
create or replace function public.campusbuy_run_json(p_run uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'max_orders', r.max_orders, 'order_deadline', r.order_deadline,
    'pickup_time', r.pickup_time, 'notes', r.notes, 'created_at', r.created_at, 'closed_at', r.closed_at, 'ended_at', r.ended_at,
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

-- 管理者儲存店家：新增 p_name_translations。傳 null 代表保留原本的外文店名（相容舊版前端）。
drop function public.admin_save_restaurant(uuid, text, text, double precision, double precision, text, text);
create function public.admin_save_restaurant(
  p_id uuid, p_name text, p_address text, p_lat double precision, p_lng double precision,
  p_category text default '', p_description text default '', p_name_translations jsonb default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_row public.restaurants%rowtype;
begin
  if not exists (select 1 from public.app_admins where user_id = public.campusbuy_require_uid()) then
    raise exception 'NOT_ADMIN';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or p_address is null or char_length(btrim(p_address)) not between 1 and 200
     or char_length(btrim(coalesce(p_category, ''))) > 40
     or char_length(btrim(coalesce(p_description, ''))) > 500
     or p_lat is null or not (p_lat between -90 and 90)
     or p_lng is null or not (p_lng between -180 and 180)
     or (p_name_translations is not null and jsonb_typeof(p_name_translations) <> 'object') then
    raise exception 'RESTAURANT_INVALID';
  end if;
  if p_id is null then
    insert into public.restaurants (name, address, lat, lng, category, description, name_translations)
    values (btrim(p_name), btrim(p_address), p_lat, p_lng, btrim(coalesce(p_category, '')), btrim(coalesce(p_description, '')),
            public.campusbuy_clean_name_translations(coalesce(p_name_translations, '{}'::jsonb)))
    returning * into v_row;
  else
    update public.restaurants set name = btrim(p_name), address = btrim(p_address),
      lat = p_lat, lng = p_lng, category = btrim(coalesce(p_category, '')),
      description = btrim(coalesce(p_description, '')),
      name_translations = case when p_name_translations is null then name_translations
                               else public.campusbuy_clean_name_translations(p_name_translations) end
    where id = p_id returning * into v_row;
    if not found then raise exception 'RESTAURANT_NOT_FOUND'; end if;
  end if;
  return to_jsonb(v_row);
end $$;
revoke all on function public.admin_save_restaurant(uuid, text, text, double precision, double precision, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_restaurant(uuid, text, text, double precision, double precision, text, text, jsonb) to authenticated;

-- ════════════════ 二、單一裝置登入 ════════════════
-- 每個帳號只承認最新一次登入的工作階段（Supabase JWT 的 session_id）。
-- 舊裝置之後呼叫任何交易或讀取 RPC 都會收到 SESSION_REPLACED，前端據此自動登出。

create table public.user_sessions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  session_id uuid not null,
  device text not null default '',
  claimed_at timestamptz not null default now()
);
alter table public.user_sessions enable row level security;
revoke all privileges on table public.user_sessions from public, anon, authenticated;
grant select on public.user_sessions to authenticated;
create policy user_sessions_read_own on public.user_sessions for select to authenticated
  using (user_id = (select auth.uid()));

create function public.campusbuy_current_session()
returns uuid language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid
$$;
revoke all on function public.campusbuy_current_session() from public, anon, authenticated;

-- 所有 RPC 共用的身分檢查，加上「是否為最新登入的裝置」
create or replace function public.campusbuy_require_uid()
returns uuid language plpgsql stable set search_path = '' as $$
declare
  v uuid := auth.uid();
  v_latest uuid;
begin
  if v is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select session_id into v_latest from public.user_sessions where user_id = v;
  if v_latest is not null and public.campusbuy_current_session() is distinct from v_latest then
    raise exception 'SESSION_REPLACED';
  end if;
  return v;
end $$;
revoke all on function public.campusbuy_require_uid() from public, anon, authenticated;

-- 登入成功後由前端呼叫：把這台裝置登記為該帳號唯一有效的登入
create function public.claim_session(p_device text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v uuid := auth.uid();
  v_session uuid := public.campusbuy_current_session();
begin
  if v is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if v_session is null then raise exception 'SESSION_UNKNOWN'; end if;
  insert into public.user_sessions (user_id, session_id, device, claimed_at)
  values (v, v_session, left(coalesce(p_device, ''), 120), now())
  on conflict (user_id) do update
    set session_id = excluded.session_id, device = excluded.device, claimed_at = excluded.claimed_at;
end $$;

-- 前端收到 user_sessions 變更通知時呼叫，確認自己是否仍有效
create function public.check_session()
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.campusbuy_require_uid();
  return true;
end $$;

revoke all on function public.claim_session(text) from public, anon;
revoke all on function public.check_session() from public, anon;
grant execute on function public.claim_session(text) to authenticated;
grant execute on function public.check_session() to authenticated;

-- 補全現有帳號：以每個帳號最近活動的工作階段為準，其他裝置會在下次操作時被登出
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'sessions') then
    insert into public.user_sessions (user_id, session_id, device, claimed_at)
    select distinct on (s.user_id) s.user_id, s.id, 'migration', now()
    from auth.sessions s
    order by s.user_id, s.updated_at desc nulls last, s.created_at desc
    on conflict (user_id) do nothing;
  end if;
end $$;

-- 帳號頁的進行中交易也顯示外文店名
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
      'restaurant_name', (select s.name from public.runs r join public.restaurants s on s.id = r.restaurant_id where r.id = v_part.run_id),
      'restaurant_name_translations', (select s.name_translations from public.runs r join public.restaurants s on s.id = r.restaurant_id where r.id = v_part.run_id))
    end,
    'is_admin', exists (select 1 from public.app_admins where user_id = v_uid),
    'settings', (select jsonb_object_agg(key, value) from public.system_settings)
  );
end;
$$;
grant execute on function public.get_my_status() to authenticated;

-- 舊裝置可即時收到「已被取代」的通知
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'user_sessions') then
    alter publication supabase_realtime add table public.user_sessions;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
