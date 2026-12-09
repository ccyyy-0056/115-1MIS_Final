-- CampusBuy V0.2：資料表、RLS 與種子資料
-- 前置：已執行 20261209000100_create_profiles.sql
-- 所有寫入都透過 20261210000200_campusbuy_v02_functions.sql 的 RPC 進行，
-- 前端對下列資料表只有 select 權限（並受 RLS 限制）。

begin;

-- ───────────── 系統參數 ─────────────
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.system_settings (key, value, description) values
  ('initial_points', '5', '帳號初始化時發放的點數'),
  ('join_cost_points', '1', 'Buyer 每筆 Order 預扣點數'),
  ('max_orders_per_run', '5', '每團接單上限的最大值'),
  ('max_items_per_order', '2', '每筆 Order 餐點總份數上限'),
  ('pickup_timeout_minutes', '60', '超過取餐時間多久進入異常'),
  ('verify_max_attempts', '5', '驗證碼連續錯誤幾次後暫時鎖定'),
  ('verify_lock_minutes', '10', '驗證碼鎖定分鐘數');

create function public.campusbuy_setting_int(p_key text)
returns int
language sql
stable
set search_path = ''
as $$
  select (value #>> '{}')::int from public.system_settings where key = p_key
$$;

-- ───────────── 管理者 ─────────────
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ───────────── 餐廳與取餐地點 ─────────────
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  category text not null default '',
  address text not null default '',
  description text not null default '',
  lat double precision not null,
  lng double precision not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.pickup_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '',
  lat double precision not null,
  lng double precision not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

-- ───────────── 代買團與訂單 ─────────────
create table public.runs (
  id uuid primary key default gen_random_uuid(),
  helper_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id),
  pickup_location_id uuid not null references public.pickup_locations (id),
  max_orders int not null check (max_orders between 1 and 20),
  order_deadline timestamptz not null,
  pickup_time timestamptz not null,
  notes text not null default '' check (char_length(notes) <= 200),
  status text not null default 'OPEN'
    check (status in ('OPEN', 'CLOSED', 'PURCHASING', 'READY', 'COMPLETED', 'CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  ended_at timestamptz,
  check (order_deadline < pickup_time)
);
create index runs_status_idx on public.runs (status, order_deadline);
create index runs_helper_idx on public.runs (helper_id, created_at desc);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'JOINED'
    check (status in ('JOINED', 'PURCHASING', 'READY', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RESOLVED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index orders_one_live_per_run on public.orders (run_id, buyer_id) where status <> 'CANCELLED';
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  quantity int not null check (quantity between 1 and 10),
  note text not null default '' check (char_length(note) <= 120)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.pickup_verifications (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  used_at timestamptz
);

-- 單一進行中交易限制：user_id 為主鍵，同一帳號同時只能有一列。
create table public.active_participations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  role text not null check (role in ('HELPER', 'BUYER')),
  order_id uuid references public.orders (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ───────────── 點數 ─────────────
create table public.point_wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  available int not null default 0 check (available >= 0),
  held int not null default 0 check (held >= 0),
  updated_at timestamptz not null default now()
);

-- kind：INITIAL 初始發放、HOLD 加入預扣、REFUND 取消退點、
--       SPEND 交易完成扣除預扣、EARN Helper 獲得報酬
create table public.point_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  kind text not null check (kind in ('INITIAL', 'HOLD', 'REFUND', 'SPEND', 'EARN')),
  delta_available int not null,
  delta_held int not null,
  note text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);
-- 防止重複發放初始點數、重複扣點、退點及重複發放獎勵
create unique index point_tx_one_initial on public.point_transactions (user_id) where kind = 'INITIAL';
create unique index point_tx_once_per_order on public.point_transactions (order_id, user_id, kind) where order_id is not null;
create index point_tx_user_idx on public.point_transactions (user_id, id desc);

-- ───────────── 聊天室與異常 ─────────────
create table public.messages (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.runs (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  kind text not null default 'TEXT' check (kind in ('TEXT', 'SYSTEM')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index messages_run_idx on public.messages (run_id, id);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  run_id uuid not null references public.runs (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 300),
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  resolution text check (resolution in ('REFUND_BUYER', 'PAY_HELPER')),
  resolution_note text not null default '',
  resolved_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index disputes_one_open_per_order on public.disputes (order_id) where status = 'OPEN';

-- ───────────── 權限 ─────────────
do $$
declare t text;
begin
  foreach t in array array['system_settings','app_admins','restaurants','pickup_locations','runs','orders',
    'order_items','pickup_verifications','active_participations','point_wallets','point_transactions',
    'messages','disputes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', t);
  end loop;
end $$;

revoke all on function public.campusbuy_setting_int(text) from public, anon, authenticated;

-- 登入者可讀的資料表（RLS 再過濾）；寫入一律走 RPC。
-- pickup_verifications、app_admins、disputes 不開放直接讀取。
grant select on public.system_settings, public.restaurants, public.pickup_locations,
  public.runs, public.orders, public.order_items, public.active_participations,
  public.point_wallets, public.point_transactions, public.messages to authenticated;

create policy settings_read on public.system_settings for select to authenticated using (true);
create policy restaurants_read on public.restaurants for select to authenticated using (is_active);
create policy pickup_locations_read on public.pickup_locations for select to authenticated using (is_active);

-- 成員判斷：Helper 或擁有未取消訂單的 Buyer。security definer 避免 RLS 互相遞迴。
create function public.campusbuy_is_run_member(p_run_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.runs r where r.id = p_run_id and r.helper_id = (select auth.uid()))
      or exists (select 1 from public.orders o
                 where o.run_id = p_run_id and o.buyer_id = (select auth.uid()) and o.status <> 'CANCELLED')
$$;
revoke all on function public.campusbuy_is_run_member(uuid) from public, anon;
grant execute on function public.campusbuy_is_run_member(uuid) to authenticated;

create policy runs_read on public.runs for select to authenticated
  using (status = 'OPEN' or public.campusbuy_is_run_member(id));

create policy orders_read on public.orders for select to authenticated
  using (buyer_id = (select auth.uid())
         or exists (select 1 from public.runs r where r.id = run_id and r.helper_id = (select auth.uid())));

create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o join public.runs r on r.id = o.run_id
                 where o.id = order_id and (o.buyer_id = (select auth.uid()) or r.helper_id = (select auth.uid()))));

create policy participations_read_own on public.active_participations for select to authenticated
  using (user_id = (select auth.uid()));
create policy wallets_read_own on public.point_wallets for select to authenticated
  using (user_id = (select auth.uid()));
create policy point_tx_read_own on public.point_transactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy messages_read_members on public.messages for select to authenticated
  using (public.campusbuy_is_run_member(run_id));

-- ───────────── 初始 5 點（每個帳號僅一次） ─────────────
create function public.campusbuy_init_wallet()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_points int := public.campusbuy_setting_int('initial_points');
begin
  insert into public.point_wallets (user_id, available) values (new.id, v_points)
  on conflict (user_id) do nothing;
  if found then
    insert into public.point_transactions (user_id, kind, delta_available, delta_held, note)
    values (new.id, 'INITIAL', v_points, 0, '帳號初始化點數');
  end if;
  return new;
end;
$$;
revoke all on function public.campusbuy_init_wallet() from public, anon, authenticated;

create trigger campusbuy_profiles_init_wallet
  after insert on public.profiles
  for each row execute function public.campusbuy_init_wallet();

-- 為既有帳號補發（已有錢包者不重複發放）
with created as (
  insert into public.point_wallets (user_id, available)
  select p.id, public.campusbuy_setting_int('initial_points') from public.profiles p
  on conflict (user_id) do nothing
  returning user_id, available
)
insert into public.point_transactions (user_id, kind, delta_available, delta_held, note)
select user_id, 'INITIAL', available, 0, '帳號初始化點數' from created;

-- ───────────── 種子資料（與 src/services/api/seedData.js 一致） ─────────────
insert into public.restaurants (id, name, category, address, description, lat, lng) values
  ('11111111-0000-4000-8000-000000000001', '指南路雞肉飯', '便當／飯類', '指南路二段（示範）', '雞肉飯、滷排骨飯、燙青菜', 24.98855, 121.57395),
  ('11111111-0000-4000-8000-000000000002', '政大自助餐', '自助餐', '指南路二段（示範）', '自選菜色，份量大', 24.98878, 121.57520),
  ('11111111-0000-4000-8000-000000000003', '萬壽路牛肉麵', '麵食', '萬壽路（示範）', '紅燒牛肉麵、清燉牛肉麵', 24.98920, 121.57760),
  ('11111111-0000-4000-8000-000000000004', '老街鍋燒意麵', '麵食', '指南路二段（示範）', '鍋燒意麵、烏龍麵', 24.98832, 121.57230),
  ('11111111-0000-4000-8000-000000000005', '河堤早午餐', '早午餐', '環山一道（示範）', '蛋餅、漢堡、鐵板麵', 24.98520, 121.57360),
  ('11111111-0000-4000-8000-000000000006', '道南咖哩屋', '咖哩／日式', '指南路三段（示範）', '豬排咖哩、雞腿咖哩', 24.98650, 121.57980),
  ('11111111-0000-4000-8000-000000000007', '政大滷味', '小吃', '指南路二段（示範）', '自選滷味，可加麵', 24.98905, 121.57640),
  ('11111111-0000-4000-8000-000000000008', '山下越式河粉', '異國料理', '萬興里（示範）', '牛肉河粉、法國麵包', 24.99010, 121.57450);

insert into public.pickup_locations (id, name, description, lat, lng, sort_order) values
  ('22222222-0000-4000-8000-000000000001', '政大正門', '校門口警衛室旁', 24.98668, 121.57605, 1),
  ('22222222-0000-4000-8000-000000000002', '行政大樓前', '行政大樓一樓大門口', 24.98640, 121.57530, 2),
  ('22222222-0000-4000-8000-000000000003', '中正圖書館門口', '總圖正門階梯', 24.98705, 121.57470, 3),
  ('22222222-0000-4000-8000-000000000004', '綜合院館', '綜院北棟一樓', 24.98790, 121.57440, 4),
  ('22222222-0000-4000-8000-000000000005', '四維堂', '四維堂前廣場', 24.98605, 121.57430, 5);

-- ───────────── Realtime ─────────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.runs, public.orders, public.messages, public.point_wallets;
  end if;
end $$;

commit;
