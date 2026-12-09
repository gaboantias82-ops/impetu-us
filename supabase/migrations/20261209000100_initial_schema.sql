-- ÍMPETU US — Supabase foundation
-- Migration: 20261209000100_initial_schema.sql
-- IMPORTANT: Review before running. This migration creates schema only; it does not
-- import legacy browser data, issue welcome credits, connect Telegram, or process payments.
-- Intended to be applied once to a new Supabase project.

begin;

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete restrict,
  telegram_id text not null unique,
  telegram_username text,
  display_name text,
  photo_url text,
  account_status text not null default 'active'
    check (account_status in ('active','suspended','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.legacy_snapshots (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.players(id) on delete restrict,
  source text not null default 'browser_local_storage',
  legacy_key text,
  captured_at timestamptz not null default now(),
  payload jsonb not null,
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed','reviewed','rejected','archived')),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  notes text
);

create table if not exists public.wallets (
  player_id uuid primary key references public.players(id) on delete restrict,
  currency_code text not null default 'US',
  available_balance numeric(20,6) not null default 0 check (available_balance >= 0),
  held_balance numeric(20,6) not null default 0 check (held_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,6) not null check (amount > 0),
  bucket text not null default 'available' check (bucket in ('available','held')),
  entry_type text not null check (entry_type in (
    'welcome_credit','deposit','mission_reward','purchase',
    'withdrawal_hold','withdrawal_release','withdrawal_paid',
    'admin_adjustment','campaign_reward','migration_adjustment'
  )),
  reference_type text,
  reference_id text,
  idempotency_key text not null unique,
  description text,
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists ledger_entries_player_created_idx
  on public.ledger_entries(player_id, created_at desc);
create index if not exists legacy_snapshots_player_captured_idx
  on public.legacy_snapshots(player_id, captured_at desc);

create table if not exists public.game_states (
  player_id uuid primary key references public.players(id) on delete restrict,
  energy integer not null default 100 check (energy >= 0),
  xp bigint not null default 0 check (xp >= 0),
  streak integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  best_score bigint not null default 0 check (best_score >= 0),
  last_work_date date,
  daily_date date,
  daily_done boolean not null default false,
  state_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  reward_amount numeric(20,6) not null default 0 check (reward_amount >= 0),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_missions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  mission_id uuid not null references public.missions(id) on delete restrict,
  status text not null default 'in_progress'
    check (status in ('in_progress','completed','claimed','rejected')),
  progress jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(player_id, mission_id)
);

create table if not exists public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null default 'USDT' check (asset_code = 'USDT'),
  network text not null check (network in ('BEP20','TRC20')),
  amount numeric(20,6) not null check (amount > 0),
  txid text,
  status text not null default 'pending'
    check (status in ('pending','under_review','approved','rejected','cancelled')),
  admin_note text,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  credited_ledger_entry_id uuid references public.ledger_entries(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists deposit_requests_txid_unique
  on public.deposit_requests(lower(txid)) where txid is not null;
create index if not exists deposit_requests_status_created_idx
  on public.deposit_requests(status, created_at);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null default 'USDT' check (asset_code = 'USDT'),
  network text not null check (network in ('BEP20','TRC20')),
  amount numeric(20,6) not null check (amount > 0),
  fee_amount numeric(20,6) not null default 0 check (fee_amount >= 0),
  destination_address text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','paid','cancelled')),
  payout_txid text,
  admin_note text,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists withdrawal_requests_payout_txid_unique
  on public.withdrawal_requests(lower(payout_txid)) where payout_txid is not null;
create index if not exists withdrawal_requests_status_created_idx
  on public.withdrawal_requests(status, created_at);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null default 'admin' check (role in ('admin','super_admin','finance')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete restrict,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs(created_at desc);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  status text not null default 'draft'
    check (status in ('draft','scheduled','active','paused','completed','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campaign_budgets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  budget_amount numeric(20,6) not null check (budget_amount >= 0),
  spent_amount numeric(20,6) not null default 0 check (spent_amount >= 0),
  currency_code text not null default 'US',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(campaign_id)
);

-- Admin lookup is SECURITY DEFINER to avoid recursive RLS on admin_users.
create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and is_active = true
  );
$$;

-- All balance changes must go through a trusted server-side operation.
-- This function is intentionally not executable by anon/authenticated clients.
create or replace function public.post_wallet_entry(
  p_player_id uuid,
  p_direction text,
  p_amount numeric,
  p_bucket text,
  p_entry_type text,
  p_idempotency_key text,
  p_reference_type text default null,
  p_reference_id text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_wallet public.wallets%rowtype;
  v_existing public.ledger_entries%rowtype;
  v_entry_id uuid;
  v_new_balance numeric(20,6);
begin
  if p_direction not in ('credit','debit') then
    raise exception 'Invalid direction';
  end if;
  if p_bucket not in ('available','held') then
    raise exception 'Invalid wallet bucket';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;
  if coalesce(length(trim(p_idempotency_key)),0) = 0 then
    raise exception 'Idempotency key is required';
  end if;

  select * into v_existing
  from public.ledger_entries
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.player_id <> p_player_id
       or v_existing.direction <> p_direction
       or v_existing.amount <> p_amount
       or v_existing.bucket <> p_bucket
       or v_existing.entry_type <> p_entry_type then
      raise exception 'Idempotency key already used with different parameters';
    end if;
    return v_existing.id;
  end if;

  insert into public.wallets(player_id)
  values (p_player_id)
  on conflict (player_id) do nothing;

  select * into v_wallet
  from public.wallets
  where player_id = p_player_id
  for update;

  if p_bucket = 'available' then
    v_new_balance := v_wallet.available_balance
      + case when p_direction = 'credit' then p_amount else -p_amount end;
    if v_new_balance < 0 then
      raise exception 'Insufficient available balance';
    end if;
    update public.wallets
      set available_balance = v_new_balance, updated_at = now()
      where player_id = p_player_id;
  else
    v_new_balance := v_wallet.held_balance
      + case when p_direction = 'credit' then p_amount else -p_amount end;
    if v_new_balance < 0 then
      raise exception 'Insufficient held balance';
    end if;
    update public.wallets
      set held_balance = v_new_balance, updated_at = now()
      where player_id = p_player_id;
  end if;

  insert into public.ledger_entries(
    player_id, direction, amount, bucket, entry_type,
    reference_type, reference_id, idempotency_key, description
  ) values (
    p_player_id, p_direction, p_amount, p_bucket, p_entry_type,
    p_reference_type, p_reference_id, p_idempotency_key, p_description
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

-- Ledger is append-only: corrections are compensating entries, never edits/deletes.
create or replace function public.prevent_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ledger_entries is append-only';
end;
$$;

drop trigger if exists ledger_entries_no_update on public.ledger_entries;
create trigger ledger_entries_no_update
  before update or delete on public.ledger_entries
  for each row execute function public.prevent_ledger_mutation();

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'players','wallets','game_states','missions','player_missions',
    'deposit_requests','withdrawal_requests','campaigns','campaign_budgets'
  ] loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end $$;

-- Enable RLS on every application table.
alter table public.players enable row level security;
alter table public.legacy_snapshots enable row level security;
alter table public.wallets enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.game_states enable row level security;
alter table public.missions enable row level security;
alter table public.player_missions enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_budgets enable row level security;

-- Remove broad defaults. Edge Functions using the service role perform writes.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on public.players, public.wallets, public.ledger_entries,
  public.game_states, public.missions, public.player_missions,
  public.deposit_requests, public.withdrawal_requests, public.campaigns,
  public.admin_users to authenticated;

create policy players_select_self on public.players
  for select to authenticated using (id = auth.uid());
create policy wallets_select_self on public.wallets
  for select to authenticated using (player_id = auth.uid());
create policy ledger_select_self on public.ledger_entries
  for select to authenticated using (player_id = auth.uid());
create policy game_states_select_self on public.game_states
  for select to authenticated using (player_id = auth.uid());
create policy missions_select_active on public.missions
  for select to authenticated using (is_active = true);
create policy player_missions_select_self on public.player_missions
  for select to authenticated using (player_id = auth.uid());
create policy deposits_select_self on public.deposit_requests
  for select to authenticated using (player_id = auth.uid());
create policy withdrawals_select_self on public.withdrawal_requests
  for select to authenticated using (player_id = auth.uid());
create policy campaigns_select_active on public.campaigns
  for select to authenticated using (
    status = 'active'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now())
  );
create policy admin_users_select_self on public.admin_users
  for select to authenticated using (user_id = auth.uid());

-- No client-side insert/update/delete policies are created.
-- legacy_snapshots, admin_audit_logs and campaign_budgets are server/admin only.

grant execute on function public.is_active_admin() to authenticated;
revoke all on function public.post_wallet_entry(uuid,text,numeric,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.post_wallet_entry(uuid,text,numeric,text,text,text,text,text,text)
  to service_role;
revoke all on function public.prevent_ledger_mutation() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

commit;
