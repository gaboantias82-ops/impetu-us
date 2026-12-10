-- ÍMPETU US: USDT deposit intake foundation (prelaunch only).
-- This migration is stored in GitHub and is NOT applied to Supabase.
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

alter table public.deposit_requests
  add column if not exists admin_note text,
  add column if not exists verified_confirmations integer not null default 0,
  add column if not exists verified_at timestamptz,
  add column if not exists verification_source text,
  add column if not exists credited_ledger_entry_id bigint references public.ledger_entries(id);

create unique index if not exists deposit_requests_tx_hash_unique
  on public.deposit_requests (lower(tx_hash));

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
  v_wallet public.wallets%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_credited bigint;
  v_entry_id bigint;
  v_min_confirmations integer;
begin
  if not exists (
    select 1 from public.admin_users
    where user_id = p_admin_user_id and is_active = true
      and role in ('owner','admin','finance')
  ) then
    raise exception 'No autorizado para revisar depósitos';
  end if;

  select * into v_req from public.deposit_requests
  where id = p_deposit_id for update;
  if not found then raise exception 'Solicitud de depósito no encontrada'; end if;
  if v_req.status <> 'pending' then raise exception 'La solicitud ya fue procesada'; end if;

  if not p_approve then
    update public.deposit_requests
      set status = 'rejected', reviewed_by = p_admin_user_id,
          reviewed_at = now()
      where id = p_deposit_id;
    return jsonb_build_object('status','rejected','deposit_id',p_deposit_id);
  end if;

  select * into v_cfg from public.treasury_config where id = true;
  v_min_confirmations := case when v_req.network = 'TRC20'
    then v_cfg.min_trc20_confirmations else v_cfg.min_bep20_confirmations end;

  if not (p_tx_verified and p_network_verified and p_recipient_verified)
     or p_confirmations < v_min_confirmations then
    raise exception 'Verificación incompleta: TXID, red, destinatario y confirmaciones son obligatorios';
  end if;

  select * into v_wallet from public.wallets
    where player_id = v_req.player_id for update;
  if not found then raise exception 'Billetera del jugador no encontrada'; end if;

  -- Conversión prevista del juego: 1 USDT = 1,000 US internos.
  v_credited := floor(v_req.amount_usdt * 1000)::bigint;
  if v_credited < 1 then raise exception 'Importe demasiado pequeño para acreditar'; end if;

  update public.wallets
    set balance_us = balance_us + v_credited, updated_at = now()
    where player_id = v_req.player_id
    returning * into v_wallet;

  insert into public.ledger_entries
    (player_id, entry_type, amount_us, balance_after, reference_id,
     description, idempotency_key, metadata)
  values
    (v_req.player_id, 'usdt_deposit', v_credited, v_wallet.balance_us,
     v_req.id, 'Depósito USDT verificado · ' || v_req.network,
     'deposit:' || v_req.id::text,
     jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,
       'amount_usdt',v_req.amount_usdt,'confirmations',p_confirmations))
  returning id into v_entry_id;

  update public.deposit_requests
    set status = 'approved', credited_us = v_credited,
        credited_ledger_entry_id = v_entry_id,
        reviewed_by = p_admin_user_id, reviewed_at = now(),
        verified_confirmations = p_confirmations, verified_at = now(),
        verification_source = 'admin_verified',
        admin_note = p_admin_note
    where id = p_deposit_id;

  return jsonb_build_object('status','approved','deposit_id',p_deposit_id,
    'credited_us',v_credited,'ledger_entry_id',v_entry_id,
    'balance_us',v_wallet.balance_us);
end;
$$;

revoke all on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  from public, anon, authenticated;
grant execute on function public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text)
  to service_role;

commit;
