-- ÍMPETU US · sponsor monetization and real-currency ledger foundation
-- Additive only. No balances are created, no provider is activated, and no payout is sent.
begin;

create table if not exists public.sponsor_providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_-]{2,40}$'),
  display_name text not null,
  integration_type text not null default 'offerwall' check (integration_type in ('offerwall','rewarded_video','direct_sponsor','survey','other')),
  status text not null default 'not_connected' check (status in ('not_connected','application_pending','approved','paused','rejected')),
  publisher_reference text,
  settlement_currency text,
  settlement_method text,
  settlement_network text,
  public_config jsonb not null default '{}'::jsonb,
  private_config_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sponsor_campaigns (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid references public.sponsor_providers(id) on delete restrict,
  code text not null unique,
  title text not null,
  description text,
  external_campaign_ref text,
  status text not null default 'draft' check (status in ('draft','pending_review','active','paused','completed','rejected')),
  reward_asset text not null default 'USD' check (reward_asset in ('USD','USDT','USDC')),
  reward_per_conversion numeric(20,8) not null default 0 check (reward_per_conversion >= 0),
  publisher_revenue_per_conversion numeric(20,8) not null default 0 check (publisher_revenue_per_conversion >= 0),
  daily_cap integer check (daily_cap is null or daily_cap > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  terms_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists sponsor_campaigns_status_idx on public.sponsor_campaigns(status, starts_at, ends_at);

create table if not exists public.sponsor_conversions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  provider_id uuid not null references public.sponsor_providers(id) on delete restrict,
  campaign_id uuid references public.sponsor_campaigns(id) on delete restrict,
  external_event_id text not null,
  external_user_ref text,
  gross_revenue numeric(20,8) not null default 0 check (gross_revenue >= 0),
  player_reward numeric(20,8) not null default 0 check (player_reward >= 0),
  reward_asset text not null default 'USD' check (reward_asset in ('USD','USDT','USDC')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','reversed')),
  validation_reason text,
  provider_payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider_id, external_event_id)
);
create index if not exists sponsor_conversions_player_idx on public.sponsor_conversions(player_id, created_at desc);
create index if not exists sponsor_conversions_status_idx on public.sponsor_conversions(status, created_at);

create table if not exists public.cash_wallets (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null check (asset_code in ('USD','USDT','USDC')),
  available_balance numeric(20,8) not null default 0 check (available_balance >= 0),
  pending_balance numeric(20,8) not null default 0 check (pending_balance >= 0),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(player_id, asset_code)
);

create table if not exists public.cash_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null check (asset_code in ('USD','USDT','USDC')),
  direction text not null check (direction in ('credit','debit')),
  bucket text not null default 'pending' check (bucket in ('pending','available','payout_hold')),
  amount numeric(20,8) not null check (amount > 0),
  entry_type text not null check (entry_type in ('sponsor_pending','sponsor_approved','sponsor_reversed','payout_hold','payout_release','payout_paid','admin_adjustment')),
  reference_type text,
  reference_id uuid,
  idempotency_key text not null unique,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cash_ledger_player_created_idx on public.cash_ledger_entries(player_id, created_at desc);

create table if not exists public.cash_payout_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  asset_code text not null check (asset_code in ('USDT','USDC')),
  network text not null,
  amount numeric(20,8) not null check (amount > 0),
  destination_address text not null,
  status text not null default 'requested' check (status in ('requested','under_review','approved','rejected','processing','paid','cancelled')),
  payout_provider text,
  payout_reference text,
  transaction_hash text,
  review_note text,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cash_payout_status_idx on public.cash_payout_requests(status, created_at);
create unique index if not exists cash_payout_tx_hash_unique on public.cash_payout_requests(lower(transaction_hash)) where transaction_hash is not null;

create table if not exists public.sponsor_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.sponsor_providers(id) on delete restrict,
  external_event_id text not null,
  signature_valid boolean not null default false,
  processing_status text not null default 'received' check (processing_status in ('received','verified','processed','rejected','error')),
  payload_hash text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error_message text,
  unique(provider_id, external_event_id)
);

create or replace function public.prevent_cash_ledger_mutation()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'cash_ledger_entries is append-only; post a compensating entry instead';
end;
$$;
drop trigger if exists cash_ledger_no_update on public.cash_ledger_entries;
create trigger cash_ledger_no_update before update or delete on public.cash_ledger_entries
for each row execute function public.prevent_cash_ledger_mutation();

-- No browser/client role can read or mutate money, provider credentials or webhook records.
alter table public.sponsor_providers enable row level security;
alter table public.sponsor_campaigns enable row level security;
alter table public.sponsor_conversions enable row level security;
alter table public.cash_wallets enable row level security;
alter table public.cash_ledger_entries enable row level security;
alter table public.cash_payout_requests enable row level security;
alter table public.sponsor_webhook_events enable row level security;
revoke all on public.sponsor_providers, public.sponsor_campaigns, public.sponsor_conversions,
  public.cash_wallets, public.cash_ledger_entries, public.cash_payout_requests,
  public.sponsor_webhook_events from anon, authenticated;

commit;
