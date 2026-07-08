-- ============================================================
-- quant-lancy-site Supabase 数据库初始化脚本
-- 包含 5 张表：profiles、strategies、backtests、signals、watchlist
-- 全部启用 RLS（行级安全）
-- ============================================================

-- 扩展：生成随机 UUID
create extension if not exists "pgcrypto";

-- ============================================================
-- 1. profiles 表（用户资料，主键关联 auth.users）
-- ============================================================
create table if not exists public.profiles (
  id          text primary key references auth.users (id) on delete cascade,
  email       text not null,
  username    text not null,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 用户可以读取自己的 profile
drop policy if exists "profiles_select_self" on public.profiles;
create policy "profiles_select_self" on public.profiles
  for select using (auth.uid() = id);

-- 用户可以更新自己的 profile
drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update using (auth.uid() = id);

-- 用户可以插入自己的 profile（一般由触发器自动完成，此处兜底）
drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert with check (auth.uid() = id);

-- ------------------------------------------------------------
-- 触发器：新用户注册时自动创建 profile
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, username)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 2. strategies 表（策略）
-- ============================================================
create table if not exists public.strategies (
  id                uuid primary key default gen_random_uuid(),
  user_id           text not null references public.profiles (id) on delete cascade,
  name              text not null,
  description       text not null default '',
  natural_language  text not null default '',
  entry_conditions  jsonb not null default '[]'::jsonb,
  exit_conditions   jsonb not null default '[]'::jsonb,
  entry_logic       text not null default 'AND',
  exit_logic        text not null default 'AND',
  position_size     numeric not null default 0.95,
  stop_loss         numeric,
  take_profit       numeric,
  is_public         boolean not null default false,
  source            text not null default 'manual',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_strategies_user_id on public.strategies (user_id);
create index if not exists idx_strategies_is_public on public.strategies (is_public);

alter table public.strategies enable row level security;

-- 读：自己的策略 OR 公开策略
drop policy if exists "strategies_select" on public.strategies;
create policy "strategies_select" on public.strategies
  for select using (auth.uid() = user_id or is_public = true);

-- 插入：仅自己的
drop policy if exists "strategies_insert" on public.strategies;
create policy "strategies_insert" on public.strategies
  for insert with check (auth.uid() = user_id);

-- 更新：仅自己的
drop policy if exists "strategies_update" on public.strategies;
create policy "strategies_update" on public.strategies
  for update using (auth.uid() = user_id);

-- 删除：仅自己的
drop policy if exists "strategies_delete" on public.strategies;
create policy "strategies_delete" on public.strategies
  for delete using (auth.uid() = user_id);

-- 自动更新 updated_at
create or replace function public.update_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_strategies_updated_at on public.strategies;
create trigger trg_strategies_updated_at
  before update on public.strategies
  for each row execute function public.update_updated_at();

-- ============================================================
-- 3. backtests 表（回测历史）
-- ============================================================
create table if not exists public.backtests (
  id                uuid primary key default gen_random_uuid(),
  user_id           text not null references public.profiles (id) on delete cascade,
  strategy_id       uuid references public.strategies (id) on delete set null,
  symbol            text not null,
  interval          text not null,
  start_time        bigint not null,
  end_time          bigint not null,
  initial_capital   numeric not null,
  fee_rate          numeric not null,
  result            jsonb not null,
  metrics           jsonb not null,
  created_at        timestamptz not null default now()
);

create index if not exists idx_backtests_user_id on public.backtests (user_id);
create index if not exists idx_backtests_strategy_id on public.backtests (strategy_id);

alter table public.backtests enable row level security;

-- 所有操作仅限自己的回测
drop policy if exists "backtests_select" on public.backtests;
create policy "backtests_select" on public.backtests
  for select using (auth.uid() = user_id);

drop policy if exists "backtests_insert" on public.backtests;
create policy "backtests_insert" on public.backtests
  for insert with check (auth.uid() = user_id);

drop policy if exists "backtests_update" on public.backtests;
create policy "backtests_update" on public.backtests
  for update using (auth.uid() = user_id);

drop policy if exists "backtests_delete" on public.backtests;
create policy "backtests_delete" on public.backtests
  for delete using (auth.uid() = user_id);

-- ============================================================
-- 4. signals 表（交易信号）
-- ============================================================
create table if not exists public.signals (
  id                uuid primary key default gen_random_uuid(),
  symbol            text not null,
  strategy_id       uuid references public.strategies (id) on delete cascade,
  signal            text not null,
  price             numeric not null,
  timestamp         bigint not null,
  reason            text not null default '',
  confidence        numeric not null default 0,
  created_at        timestamptz not null default now()
);

create index if not exists idx_signals_symbol on public.signals (symbol);
create index if not exists idx_signals_strategy_id on public.signals (strategy_id);
create index if not exists idx_signals_created_at on public.signals (created_at desc);

alter table public.signals enable row level security;

-- 已登录用户均可读取信号（用于信号广场展示）
drop policy if exists "signals_select" on public.signals;
create policy "signals_select" on public.signals
  for select using (auth.role() = 'authenticated');

-- 已登录用户均可插入信号
drop policy if exists "signals_insert" on public.signals;
create policy "signals_insert" on public.signals
  for insert with check (auth.role() = 'authenticated');

drop policy if exists "signals_delete" on public.signals;
create policy "signals_delete" on public.signals
  for delete using (auth.role() = 'authenticated');

-- ============================================================
-- 5. watchlist 表（自选列表）
-- ============================================================
create table if not exists public.watchlist (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles (id) on delete cascade,
  symbol      text not null,
  created_at  timestamptz not null default now(),
  unique (user_id, symbol)
);

create index if not exists idx_watchlist_user_id on public.watchlist (user_id);

alter table public.watchlist enable row level security;

-- 仅限本人操作自选
drop policy if exists "watchlist_select" on public.watchlist;
create policy "watchlist_select" on public.watchlist
  for select using (auth.uid() = user_id);

drop policy if exists "watchlist_insert" on public.watchlist;
create policy "watchlist_insert" on public.watchlist
  for insert with check (auth.uid() = user_id);

drop policy if exists "watchlist_delete" on public.watchlist;
create policy "watchlist_delete" on public.watchlist
  for delete using (auth.uid() = user_id);

-- ============================================================
-- 完成
-- ============================================================
