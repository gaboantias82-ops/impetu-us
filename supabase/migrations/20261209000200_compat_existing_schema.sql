-- ÍMPETU US — additive compatibility layer for the existing schema
-- Migration: 20261209000200_compat_existing_schema.sql
--
-- This migration PRESERVES the existing tables:
-- players, wallets, deposit_requests, withdrawal_requests.
-- It does not rename, drop, truncate, rewrite or credit records in them.
-- It adds only supplemental tables. Payment and wallet mutations remain disabled.

begin;

-- Fail early with a clear message rather than guessing at key types.
do $$
declare
  v_type text;
begin
  select data_type into v_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'players'
    and column_name = 'id';

  if v_type is distinct from 'uuid' then
    raise exception 'Compatibility check failed: public.players.id must be uuid; found %', coalesce(v_type, 'missing');
  end if;
end $$;

create extension if not exists pgcrypto;

create table if not exists public.legacy_snapshots (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.players(id) on delete restrict,
  source text not null default 'existing_supabase_schema',
  captured_at timestamptz not null default now(),
  payload jsonb not null,
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed','reviewed','rejected','archived')),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  notes text
);

create index if not exists legacy_snapshots_player_captured_idx
  on public.legacy_snapshots(player_id, captured_at desc);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  direction text not null check (direction in ('credit','debit')),
  amount numeric(20,6) not null check (amount > 0),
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

-- Enable RLS and grant no client access yet. The trusted server layer will be
-- implemented and tested before any player/admin API permissions are granted.
alter table public.legacy_snapshots enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.game_states enable row level security;
alter table public.missions enable row level security;
alter table public.player_missions enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_budgets enable row level security;

revoke all on public.legacy_snapshots, public.ledger_entries, public.game_states,
  public.missions, public.player_missions, public.admin_users,
  public.admin_audit_logs, public.campaigns, public.campaign_budgets
  from anon, authenticated;

commit;
