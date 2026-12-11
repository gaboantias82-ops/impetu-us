-- ÍMPETU USDT treasury foundation. Apply only in a reviewed staging migration.
begin;
create table if not exists public.treasury_config (
  id boolean primary key default true check (id),
  asset_code text not null default 'USDT' check (asset_code = 'USDT'),
  trc20_address text not null,
  bep20_address text not null,
  deposit_intake_enabled boolean not null default false,
  auto_credit_enabled boolean not null default false,
  min_trc20_confirmations integer not null default 20 check (min_trc20_confirmations > 0),
  min_bep20_confirmations integer not null default 15 check (min_bep20_confirmations > 0),
  updated_at timestamptz not null default now()
);
insert into public.treasury_config(id,trc20_address,bep20_address,deposit_intake_enabled,auto_credit_enabled)
values(true,'TZGJUEXHZigQFrsagcELoaTr9U5bkCkxtr','0xe3ec3689fb8056fae53894efee1611db63c0548e',false,false)
on conflict(id) do update set trc20_address=excluded.trc20_address,bep20_address=excluded.bep20_address,
deposit_intake_enabled=false,auto_credit_enabled=false,updated_at=now();
alter table public.treasury_config enable row level security;
revoke all on public.treasury_config from anon,authenticated;
grant select,insert,update,delete on public.treasury_config to service_role;

alter table public.deposit_requests
 add column if not exists amount_usdt numeric(20,8),
 add column if not exists tx_hash text,
 add column if not exists credited_amount_usdt numeric(20,8),
 add column if not exists admin_note text,
 add column if not exists verified_confirmations integer not null default 0,
 add column if not exists verified_at timestamptz,
 add column if not exists verification_source text,
 add column if not exists credited_ledger_entry_id uuid;

-- The legacy staging schema linked this column to ledger_entries(bigint).
-- Do not silently discard legacy references when converting to the cash ledger UUID.
do $compat_ledger_ref$
begin
 if exists(select 1 from public.deposit_requests where credited_ledger_entry_id is not null) then
  raise exception 'Cannot migrate credited_ledger_entry_id automatically: legacy references exist';
 end if;
end
$compat_ledger_ref$;
alter table public.deposit_requests drop constraint if exists deposit_requests_credited_ledger_entry_id_fkey;
alter table public.deposit_requests alter column credited_ledger_entry_id type uuid using null::uuid;
alter table public.deposit_requests
 add constraint deposit_requests_credited_ledger_entry_id_fkey
 foreign key (credited_ledger_entry_id) references public.cash_ledger_entries(id) on delete restrict;
do $compat$
begin
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='deposit_requests' and column_name='amount') then
  execute 'update public.deposit_requests set amount_usdt=amount where amount_usdt is null';
 end if;
 if exists(select 1 from information_schema.columns where table_schema='public' and table_name='deposit_requests' and column_name='txid') then
  execute 'update public.deposit_requests set tx_hash=txid where tx_hash is null';
 end if;
 if exists(select 1 from public.deposit_requests where amount_usdt is null or tx_hash is null) then
  raise exception 'Deposit compatibility failed: amount_usdt/tx_hash contains NULL';
 end if;
end $compat$;
update public.deposit_requests set tx_hash=lower(btrim(tx_hash));
alter table public.deposit_requests alter column amount_usdt set not null, alter column tx_hash set not null;
do $constraints$
begin
 if not exists(select 1 from pg_constraint where conrelid='public.deposit_requests'::regclass and conname='deposit_requests_tx_hash_format_check') then
  alter table public.deposit_requests add constraint deposit_requests_tx_hash_format_check check(length(tx_hash)=64 and tx_hash !~ '[^0-9a-f]');
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.deposit_requests'::regclass and conname='deposit_requests_amount_usdt_positive_check') then
  alter table public.deposit_requests add constraint deposit_requests_amount_usdt_positive_check check(amount_usdt>0);
 end if;
end $constraints$;
create unique index if not exists unique_deposit_tx_hash on public.deposit_requests(lower(tx_hash));

alter table public.cash_ledger_entries drop constraint if exists cash_ledger_entries_entry_type_check;
alter table public.cash_ledger_entries add constraint cash_ledger_entries_entry_type_check
 check(entry_type in ('sponsor_pending','sponsor_approved','sponsor_reversed','payout_hold','payout_release','payout_paid','admin_adjustment','deposit_received'));
commit;
