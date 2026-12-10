-- ÍMPETU US: USDT deposit intake foundation (prelaunch only).
-- Compatible with the live legacy schema and the repository's clean-install schema.
-- Source only: do not apply until staging validation is complete.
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

insert into public.treasury_config
  (id, trc20_address, bep20_address, deposit_intake_enabled, auto_credit_enabled)
values
  (true, 'TZGJUEXHZigQFrsagcELoaTr9U5bkCkxtr',
         '0xe3ec3689fb8056fae53894efee1611db63c0548e',
         false, false)
on conflict (id) do update set
  trc20_address = excluded.trc20_address,
  bep20_address = excluded.bep20_address,
  deposit_intake_enabled = false,
  auto_credit_enabled = false,
  updated_at = now();

alter table public.treasury_config enable row level security;
revoke all on public.treasury_config from anon, authenticated;
grant select, insert, update, delete on public.treasury_config to service_role;

-- Normalize both known deposit_requests layouts without dropping legacy columns.
alter table public.deposit_requests
  add column if not exists amount_usdt numeric(20,8),
  add column if not exists tx_hash text,
  add column if not exists credited_amount_usdt numeric(20,8),
  add column if not exists admin_note text,
  add column if not exists verified_confirmations integer not null default 0,
  add column if not exists verified_at timestamptz,
  add column if not exists verification_source text,
  add column if not exists credited_ledger_entry_id uuid
    references public.cash_ledger_entries(id) on delete restrict;

do $$
begin
  if exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='deposit_requests' and column_name='amount') then
    execute 'update public.deposit_requests set amount_usdt = amount where amount_usdt is null';
  end if;
  if exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='deposit_requests' and column_name='txid') then
    execute 'update public.deposit_requests set tx_hash = txid where tx_hash is null';
  end if;
  if exists (select 1 from public.deposit_requests where amount_usdt is null or tx_hash is null) then
    raise exception 'Deposit compatibility failed: amount_usdt/tx_hash contains NULL after legacy backfill';
  end if;
end $;

update public.deposit_requests set tx_hash = lower(btrim(tx_hash));

alter table public.deposit_requests
  alter column amount_usdt set not null,
  alter column tx_hash set not null;

do $
begin
  if not exists (select 1 from pg_constraint
    where conrelid='public.deposit_requests'::regclass
      and conname='deposit_requests_tx_hash_format_check') then
    alter table public.deposit_requests
      add constraint deposit_requests_tx_hash_format_check
      check (tx_hash ~ '^[0-9a-f]{64}
  on public.deposit_requests (lower(tx_hash));

-- Real-money USDT belongs in the cash ledger, never the game's virtual US wallet.
alter table public.cash_ledger_entries
  drop constraint if exists cash_ledger_entries_entry_type_check;
alter table public.cash_ledger_entries
  add constraint cash_ledger_entries_entry_type_check
  check (entry_type in (
    'sponsor_pending','sponsor_approved','sponsor_reversed',
    'payout_hold','payout_release','payout_paid','admin_adjustment',
    'deposit_received'
  ));

create or replace function public.impetu_review_deposit(
  p_admin_user_id uuid,
  p_deposit_id uuid,
  p_approve boolean,
  p_tx_verified boolean default false,
  p_network_verified boolean default false,
  p_recipient_verified boolean default false,
  p_confirmations integer default 0,
  p_admin_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.deposit_requests%rowtype;
  v_wallet public.cash_wallets%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_ledger_id uuid;
  v_min_confirmations integer;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.admin_users
    where user_id = p_admin_user_id and is_active = true
      and role in ('super_admin','admin','finance')
  ) then
    raise exception 'No autorizado para revisar depósitos';
  end if;

  select * into v_req from public.deposit_requests
    where id = p_deposit_id for update;
  if not found then raise exception 'Solicitud de depósito no encontrada'; end if;
  if v_req.status <> 'pending' then
    raise exception 'La solicitud ya fue procesada o no está pendiente';
  end if;

  if not p_approve then
    update public.deposit_requests
      set status = 'rejected', reviewed_by = p_admin_user_id,
          reviewed_at = now(), admin_note = left(p_admin_note,1000)
      where id = p_deposit_id;
    insert into public.admin_audit_logs
      (actor_user_id,action,target_type,target_id,details)
    values (p_admin_user_id,'deposit_rejected','deposit',p_deposit_id::text,
      jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash));
    return jsonb_build_object('status','rejected','deposit_id',p_deposit_id);
  end if;

  select * into v_cfg from public.treasury_config where id = true;
  if not found then raise exception 'Configuración de tesorería no disponible'; end if;
  v_min_confirmations := case when v_req.network = 'TRC20'
    then v_cfg.min_trc20_confirmations else v_cfg.min_bep20_confirmations end;

  if p_confirmations is null or p_confirmations < v_min_confirmations
     or not coalesce(p_tx_verified,false)
     or not coalesce(p_network_verified,false)
     or not coalesce(p_recipient_verified,false) then
    raise exception 'Verificación incompleta: TXID, red, destinatario y confirmaciones son obligatorios';
  end if;
  if v_req.amount_usdt is null or v_req.amount_usdt <= 0 then
    raise exception 'Importe USDT no válido';
  end if;

  insert into public.cash_wallets(player_id,asset_code,available_balance,pending_balance)
    values(v_req.player_id,'USDT',0,0)
    on conflict(player_id,asset_code) do nothing;
  select * into v_wallet from public.cash_wallets
    where player_id = v_req.player_id and asset_code = 'USDT'
    for update;
  if not found then raise exception 'No se pudo bloquear la billetera USDT'; end if;

  update public.cash_wallets
    set available_balance = available_balance + v_req.amount_usdt,
        updated_at = now()
    where id = v_wallet.id
    returning * into v_wallet;

  insert into public.cash_ledger_entries
    (player_id,asset_code,direction,bucket,amount,entry_type,
     reference_type,reference_id,idempotency_key,description,metadata)
  values
    (v_req.player_id,'USDT','credit','available',v_req.amount_usdt,
     'deposit_received','deposit',v_req.id,
     'usdt-deposit:' || v_req.id::text,
     'Depósito USDT verificado · ' || v_req.network,
     jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,
       'amount_usdt',v_req.amount_usdt,'confirmations',p_confirmations))
  returning id into v_ledger_id;

  update public.deposit_requests
    set status = 'approved', credited_amount_usdt = v_req.amount_usdt,
        credited_ledger_entry_id = v_ledger_id,
        reviewed_by = p_admin_user_id, reviewed_at = now(),
        verified_confirmations = p_confirmations, verified_at = now(),
        verification_source = 'manual_admin_review',
        admin_note = left(p_admin_note,1000)
    where id = p_deposit_id;

  insert into public.admin_audit_logs
    (actor_user_id,action,target_type,target_id,details)
  values (p_admin_user_id,'deposit_approved','deposit',p_deposit_id::text,
    jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,
      'amount_usdt',v_req.amount_usdt,'cash_ledger_entry_id',v_ledger_id,
      'confirmations',p_confirmations));

  return jsonb_build_object('status','approved','deposit_id',p_deposit_id,
    'credited_amount_usdt',v_req.amount_usdt,'cash_ledger_entry_id',v_ledger_id,
    'available_balance',v_wallet.available_balance);
end;
$$;

revoke all on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  from public, anon, authenticated;
grant execute on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  to service_role;

commit;
);
  end if;
  if not exists (select 1 from pg_constraint
    where conrelid='public.deposit_requests'::regclass
      and conname='deposit_requests_amount_usdt_positive_check') then
    alter table public.deposit_requests
      add constraint deposit_requests_amount_usdt_positive_check
      check (amount_usdt > 0);
  end if;
  if not exists (select 1 from pg_constraint
    where conrelid='public.deposit_requests'::regclass
      and conname='deposit_requests_credited_amount_check') then
    alter table public.deposit_requests
      add constraint deposit_requests_credited_amount_check
      check (credited_amount_usdt is null or credited_amount_usdt > 0);
  end if;
end $;

create unique index if not exists unique_deposit_tx_hash
  on public.deposit_requests (lower(tx_hash));

-- Real-money USDT belongs in the cash ledger, never the game's virtual US wallet.
alter table public.cash_ledger_entries
  drop constraint if exists cash_ledger_entries_entry_type_check;
alter table public.cash_ledger_entries
  add constraint cash_ledger_entries_entry_type_check
  check (entry_type in (
    'sponsor_pending','sponsor_approved','sponsor_reversed',
    'payout_hold','payout_release','payout_paid','admin_adjustment',
    'deposit_received'
  ));

create or replace function public.impetu_review_deposit(
  p_admin_user_id uuid,
  p_deposit_id uuid,
  p_approve boolean,
  p_tx_verified boolean default false,
  p_network_verified boolean default false,
  p_recipient_verified boolean default false,
  p_confirmations integer default 0,
  p_admin_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req public.deposit_requests%rowtype;
  v_wallet public.cash_wallets%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_ledger_id uuid;
  v_min_confirmations integer;
begin
  if p_admin_user_id is null or not exists (
    select 1 from public.admin_users
    where user_id = p_admin_user_id and is_active = true
      and role in ('super_admin','admin','finance')
  ) then
    raise exception 'No autorizado para revisar depósitos';
  end if;

  select * into v_req from public.deposit_requests
    where id = p_deposit_id for update;
  if not found then raise exception 'Solicitud de depósito no encontrada'; end if;
  if v_req.status <> 'pending' then
    raise exception 'La solicitud ya fue procesada o no está pendiente';
  end if;

  if not p_approve then
    update public.deposit_requests
      set status = 'rejected', reviewed_by = p_admin_user_id,
          reviewed_at = now(), admin_note = left(p_admin_note,1000)
      where id = p_deposit_id;
    insert into public.admin_audit_logs
      (actor_user_id,action,target_type,target_id,details)
    values (p_admin_user_id,'deposit_rejected','deposit',p_deposit_id::text,
      jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash));
    return jsonb_build_object('status','rejected','deposit_id',p_deposit_id);
  end if;

  select * into v_cfg from public.treasury_config where id = true;
  if not found then raise exception 'Configuración de tesorería no disponible'; end if;
  v_min_confirmations := case when v_req.network = 'TRC20'
    then v_cfg.min_trc20_confirmations else v_cfg.min_bep20_confirmations end;

  if p_confirmations is null or p_confirmations < v_min_confirmations
     or not coalesce(p_tx_verified,false)
     or not coalesce(p_network_verified,false)
     or not coalesce(p_recipient_verified,false) then
    raise exception 'Verificación incompleta: TXID, red, destinatario y confirmaciones son obligatorios';
  end if;
  if v_req.amount_usdt is null or v_req.amount_usdt <= 0 then
    raise exception 'Importe USDT no válido';
  end if;

  insert into public.cash_wallets(player_id,asset_code,available_balance,pending_balance)
    values(v_req.player_id,'USDT',0,0)
    on conflict(player_id,asset_code) do nothing;
  select * into v_wallet from public.cash_wallets
    where player_id = v_req.player_id and asset_code = 'USDT'
    for update;
  if not found then raise exception 'No se pudo bloquear la billetera USDT'; end if;

  update public.cash_wallets
    set available_balance = available_balance + v_req.amount_usdt,
        updated_at = now()
    where id = v_wallet.id
    returning * into v_wallet;

  insert into public.cash_ledger_entries
    (player_id,asset_code,direction,bucket,amount,entry_type,
     reference_type,reference_id,idempotency_key,description,metadata)
  values
    (v_req.player_id,'USDT','credit','available',v_req.amount_usdt,
     'deposit_received','deposit',v_req.id,
     'usdt-deposit:' || v_req.id::text,
     'Depósito USDT verificado · ' || v_req.network,
     jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,
       'amount_usdt',v_req.amount_usdt,'confirmations',p_confirmations))
  returning id into v_ledger_id;

  update public.deposit_requests
    set status = 'approved', credited_amount_usdt = v_req.amount_usdt,
        credited_ledger_entry_id = v_ledger_id,
        reviewed_by = p_admin_user_id, reviewed_at = now(),
        verified_confirmations = p_confirmations, verified_at = now(),
        verification_source = 'manual_admin_review',
        admin_note = left(p_admin_note,1000)
    where id = p_deposit_id;

  insert into public.admin_audit_logs
    (actor_user_id,action,target_type,target_id,details)
  values (p_admin_user_id,'deposit_approved','deposit',p_deposit_id::text,
    jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,
      'amount_usdt',v_req.amount_usdt,'cash_ledger_entry_id',v_ledger_id,
      'confirmations',p_confirmations));

  return jsonb_build_object('status','approved','deposit_id',p_deposit_id,
    'credited_amount_usdt',v_req.amount_usdt,'cash_ledger_entry_id',v_ledger_id,
    'available_balance',v_wallet.available_balance);
end;
$$;

revoke all on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  from public, anon, authenticated;
grant execute on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  to service_role;

commit;
