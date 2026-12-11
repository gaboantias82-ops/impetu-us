-- ÍMPETU US: safe, manually settled payout lifecycle.
begin;

alter table public.cash_payout_requests
  add column if not exists gross_amount_us bigint,
  add column if not exists maintenance_fee_usdt numeric(20,8),
  add column if not exists unlock_fee_usdt numeric(20,8),
  add column if not exists unlock_status text,
  add column if not exists unlock_tx_hash text,
  add column if not exists unlock_verified_at timestamptz,
  add column if not exists unlock_evidence jsonb not null default '{}'::jsonb,
  add column if not exists idempotency_key text,
  add column if not exists reserved_at timestamptz;

update public.cash_payout_requests
set unlock_status=coalesce(unlock_status,'legacy_unverified')
where unlock_status is null;

alter table public.cash_payout_requests
  alter column unlock_status set default 'pending',
  alter column unlock_status set not null;

do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.cash_payout_requests'::regclass and conname='cash_payout_unlock_status_check') then
    alter table public.cash_payout_requests add constraint cash_payout_unlock_status_check
      check(unlock_status in ('pending','verified','legacy_unverified'));
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.cash_payout_requests'::regclass and conname='cash_payout_gross_positive_check') then
    alter table public.cash_payout_requests add constraint cash_payout_gross_positive_check
      check(gross_amount_us is null or gross_amount_us > 0);
  end if;
end $$;

create unique index if not exists cash_payout_player_idempotency_uidx
  on public.cash_payout_requests(player_id,idempotency_key) where idempotency_key is not null;
create unique index if not exists cash_payout_unlock_tx_uidx
  on public.cash_payout_requests(lower(unlock_tx_hash)) where unlock_tx_hash is not null;
create unique index if not exists cash_payout_transaction_hash_uidx
  on public.cash_payout_requests(lower(transaction_hash)) where transaction_hash is not null;

create or replace function public.impetu_create_payout_request(
  p_player_id uuid,
  p_gross_amount_us bigint,
  p_network text,
  p_destination_address text,
  p_idempotency_key text
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_wallet public.wallets%rowtype;
  v_existing public.cash_payout_requests%rowtype;
  v_gross numeric(20,8);
  v_maintenance numeric(20,8);
  v_unlock numeric(20,8);
  v_net numeric(20,8);
  v_id uuid;
begin
  if p_player_id is null or p_gross_amount_us is null or p_gross_amount_us < 10000
     or mod(p_gross_amount_us,1000) <> 0 then
    raise exception 'El retiro mínimo es 10 USDT brutos y debe expresarse en múltiplos de 1.000 US';
  end if;
  if p_network not in ('TRC20','BEP20') then raise exception 'Red no válida'; end if;
  if p_network='TRC20' and p_destination_address !~ '^T[1-9A-HJ-NP-Za-km-z]{33}$' then
    raise exception 'Dirección TRC20 no válida';
  end if;
  if p_network='BEP20' and p_destination_address !~ '^0x[0-9a-fA-F]{40}$' then
    raise exception 'Dirección BEP20 no válida';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key)<16 or length(p_idempotency_key)>120 then
    raise exception 'Clave de solicitud no válida';
  end if;

  select * into v_existing from public.cash_payout_requests
    where player_id=p_player_id and idempotency_key=p_idempotency_key;
  if found then
    return jsonb_build_object('status','existing','payout_id',v_existing.id,'amount_usdt',v_existing.amount,
      'gross_amount_us',v_existing.gross_amount_us,'maintenance_fee_usdt',v_existing.maintenance_fee_usdt,
      'unlock_fee_usdt',v_existing.unlock_fee_usdt,'unlock_status',v_existing.unlock_status);
  end if;

  if exists(select 1 from public.cash_payout_requests
    where player_id=p_player_id and status in ('requested','under_review','approved','processing')) then
    raise exception 'Ya tienes una solicitud de retiro en curso';
  end if;

  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found or v_wallet.balance_us < p_gross_amount_us then
    raise exception 'Saldo US insuficiente para cubrir el importe bruto del retiro';
  end if;

  v_gross := p_gross_amount_us::numeric / 1000;
  v_maintenance := round(v_gross * 0.20,8);
  v_unlock := round(v_gross * 0.10,8);
  v_net := v_gross - v_maintenance;

  insert into public.cash_payout_requests(
    player_id,asset_code,network,amount,destination_address,status,
    gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,idempotency_key
  ) values (
    p_player_id,'USDT',p_network,v_net,p_destination_address,'under_review',
    p_gross_amount_us,v_maintenance,v_unlock,'pending',p_idempotency_key
  ) returning id into v_id;

  return jsonb_build_object('status','awaiting_unlock_payment','payout_id',v_id,
    'gross_amount_us',p_gross_amount_us,'gross_amount_usdt',v_gross,
    'maintenance_fee_usdt',v_maintenance,'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,
    'unlock_status','pending');
end;
$function$;

create or replace function public.impetu_confirm_payout_unlock(
  p_player_id uuid,
  p_payout_id uuid,
  p_tx_hash text,
  p_confirmations integer,
  p_verification_source text,
  p_evidence jsonb
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_recipient text;
  v_contract text;
  v_min_confirmations integer;
  v_ledger_id bigint;
begin
  select * into v_req from public.cash_payout_requests where id=p_payout_id and player_id=p_player_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.status<>'under_review' or v_req.unlock_status<>'pending' then
    raise exception 'La solicitud no está esperando verificación de desbloqueo';
  end if;
  if p_tx_hash is null or p_tx_hash !~ '^[0-9a-fA-F]{64}$' and p_tx_hash !~ '^0x[0-9a-fA-F]{64}$' then
    raise exception 'TXID de desbloqueo no válido';
  end if;
  select * into v_cfg from public.treasury_config where id=true;
  if not found then raise exception 'Configuración de tesorería no disponible'; end if;
  v_recipient := case when v_req.network='TRC20' then v_cfg.trc20_address else v_cfg.bep20_address end;
  v_contract := case when v_req.network='TRC20' then 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' else '0x55d398326f99059fF775485246999027B3197955' end;
  v_min_confirmations := case when v_req.network='TRC20' then v_cfg.min_trc20_confirmations else v_cfg.min_bep20_confirmations end;

  if coalesce((p_evidence->>'verified')::boolean,false) is not true
     or lower(p_evidence->>'txHash')<>lower(p_tx_hash)
     or p_evidence->>'network'<>v_req.network
     or (v_req.network='TRC20' and p_evidence->>'recipient'<>v_recipient)
     or (v_req.network='BEP20' and lower(p_evidence->>'recipient')<>lower(v_recipient))
     or (v_req.network='TRC20' and p_evidence->>'tokenContract'<>v_contract)
     or (v_req.network='BEP20' and lower(p_evidence->>'tokenContract')<>lower(v_contract))
     or coalesce((p_evidence->>'amount')::numeric,-1)<>v_req.unlock_fee_usdt
     or coalesce((p_evidence->>'confirmations')::integer,0)<v_min_confirmations
     or p_confirmations is null
     or p_confirmations<v_min_confirmations
     or coalesce(p_verification_source,'') not in ('trongrid_solidified_trc20','bsc_json_rpc_receipt')
     or (v_req.network='TRC20' and p_verification_source<>'trongrid_solidified_trc20')
     or (v_req.network='BEP20' and p_verification_source<>'bsc_json_rpc_receipt') then
    raise exception 'La evidencia de desbloqueo no coincide con la solicitud o no está confirmada';
  end if;

  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found then raise exception 'Billetera del jugador no encontrada'; end if;
  if v_wallet.balance_us<v_req.gross_amount_us then
    raise exception 'El saldo disponible cambió y ya no cubre el retiro';
  end if;

  update public.wallets set balance_us=balance_us-v_req.gross_amount_us,updated_at=now()
    where id=v_wallet.id returning * into v_wallet;
  insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
  values(p_player_id,'withdrawal_hold',v_req.gross_amount_us,v_wallet.balance_us,
    'Reserva de retiro · '||v_req.id::text,'payout-hold:'||v_req.id::text,
    jsonb_build_object('payout_id',v_req.id,'gross_us',v_req.gross_amount_us,
      'gross_usdt',v_req.gross_amount_us::numeric/1000,'maintenance_fee_usdt',v_req.maintenance_fee_usdt,
      'net_amount_usdt',v_req.amount,'unlock_fee_usdt',v_req.unlock_fee_usdt,
      'unlock_tx_hash',lower(p_tx_hash),'network',v_req.network))
  returning id into v_ledger_id;

  update public.cash_payout_requests set status='requested',unlock_status='verified',
    unlock_tx_hash=lower(p_tx_hash),unlock_verified_at=now(),unlock_evidence=p_evidence,
    reserved_at=now(),updated_at=now()
  where id=v_req.id;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(null,'payout_unlock_verified','payout',v_req.id,
    jsonb_build_object('player_id',p_player_id,'unlock_tx_hash',lower(p_tx_hash),
      'network',v_req.network,'unlock_fee_usdt',v_req.unlock_fee_usdt,'ledger_entry_id',v_ledger_id));

  return jsonb_build_object('status','requested','payout_id',v_req.id,'reserved_us',v_req.gross_amount_us,
    'net_amount_usdt',v_req.amount,'unlock_verified',true);
end;
$function$;

create or replace function public.impetu_admin_review_payout(
  p_admin_user_id uuid,
  p_payout_id uuid,
  p_action text,
  p_note text default null,
  p_transaction_hash text default null
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_wallet public.wallets%rowtype;
  v_admin_role text;
begin
  select role into v_admin_role from public.admin_users
    where user_id=p_admin_user_id and is_active=true and role in ('super_admin','admin','finance');
  if not found then raise exception 'No autorizado para procesar retiros'; end if;

  select * into v_req from public.cash_payout_requests where id=p_payout_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;

  if p_action='approve' then
    if v_req.status<>'requested' or v_req.unlock_status<>'verified' or v_req.reserved_at is null then
      raise exception 'El retiro debe tener desbloqueo verificado y saldo reservado';
    end if;
    update public.cash_payout_requests set status='approved',review_note=left(p_note,1000),
      reviewed_by=p_admin_user_id,reviewed_at=now(),updated_at=now() where id=v_req.id;
  elsif p_action='reject' then
    if v_req.status not in ('requested','under_review','approved','processing') then
      raise exception 'El retiro ya fue cerrado';
    end if;
    if v_req.reserved_at is not null then
      select * into v_wallet from public.wallets where player_id=v_req.player_id for update;
      if not found then raise exception 'Billetera del jugador no encontrada'; end if;
      update public.wallets set balance_us=balance_us+v_req.gross_amount_us,updated_at=now()
        where id=v_wallet.id returning * into v_wallet;
      insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
      values(v_req.player_id,'withdrawal_release',v_req.gross_amount_us,v_wallet.balance_us,
        'Liberación de reserva de retiro · '||v_req.id::text,'payout-release:'||v_req.id::text,
        jsonb_build_object('payout_id',v_req.id,'reason',left(p_note,1000)));
    end if;
    update public.cash_payout_requests set status='rejected',review_note=left(p_note,1000),
      reviewed_by=p_admin_user_id,reviewed_at=now(),updated_at=now() where id=v_req.id;
  elsif p_action='paid' then
    if v_req.status not in ('approved','processing') then raise exception 'El retiro debe estar aprobado antes de marcarlo pagado'; end if;
    if p_transaction_hash is null then raise exception 'El TXID del pago manual es obligatorio'; end if;
    if (v_req.network='TRC20' and p_transaction_hash !~ '^[0-9a-fA-F]{64}$')
      or (v_req.network='BEP20' and p_transaction_hash !~ '^0x[0-9a-fA-F]{64}$') then
      raise exception 'TXID de pago no válido para la red elegida';
    end if;
    update public.cash_payout_requests set status='paid',transaction_hash=lower(p_transaction_hash),
      payout_provider='manual',payout_reference=lower(p_transaction_hash),
      review_note=left(p_note,1000),reviewed_by=p_admin_user_id,
      reviewed_at=coalesce(reviewed_at,now()),paid_at=now(),updated_at=now()
      where id=v_req.id;
  else
    raise exception 'Acción de retiro no válida';
  end if;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'payout_'||p_action,'payout',v_req.id,
    jsonb_build_object('player_id',v_req.player_id,'network',v_req.network,'amount_usdt',v_req.amount,
      'gross_amount_us',v_req.gross_amount_us,'maintenance_fee_usdt',v_req.maintenance_fee_usdt,
      'unlock_fee_usdt',v_req.unlock_fee_usdt,'transaction_hash',case when p_action='paid' then lower(p_transaction_hash) else null end,
      'note',left(p_note,1000)));
  return jsonb_build_object('status',case when p_action='paid' then 'paid' when p_action='approve' then 'approved' else 'rejected' end,
    'payout_id',v_req.id,'amount_usdt',v_req.amount);
end;
$function$;

revoke all on function public.impetu_create_payout_request(uuid,bigint,text,text,text) from public,anon,authenticated;
revoke all on function public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.impetu_admin_review_payout(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.impetu_create_payout_request(uuid,bigint,text,text,text) to service_role;
grant execute on function public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) to service_role;
grant execute on function public.impetu_admin_review_payout(uuid,uuid,text,text,text) to service_role;

commit;