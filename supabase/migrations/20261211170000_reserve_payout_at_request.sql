-- ÍMPETU US: reserve gross US atomically when a payout request is created.
-- This prevents spending the same balance while the player waits to pay the separate unlock fee.
begin;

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

  -- Serialize all payout creation attempts for this player's wallet.
  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found then raise exception 'Billetera del jugador no encontrada'; end if;

  -- Recheck idempotency and active requests only after acquiring the wallet lock.
  select * into v_existing from public.cash_payout_requests
    where player_id=p_player_id and idempotency_key=p_idempotency_key;
  if found then
    return jsonb_build_object('status','existing','payout_id',v_existing.id,'amount_usdt',v_existing.amount,
      'gross_amount_us',v_existing.gross_amount_us,'maintenance_fee_usdt',v_existing.maintenance_fee_usdt,
      'unlock_fee_usdt',v_existing.unlock_fee_usdt,'unlock_status',v_existing.unlock_status,
      'reserved_at',v_existing.reserved_at);
  end if;

  if exists(select 1 from public.cash_payout_requests
    where player_id=p_player_id and status in ('requested','under_review','approved','processing')) then
    raise exception 'Ya tienes una solicitud de retiro en curso';
  end if;

  if v_wallet.balance_us < p_gross_amount_us then
    raise exception 'Saldo US insuficiente para cubrir el importe bruto del retiro';
  end if;

  v_gross := p_gross_amount_us::numeric / 1000;
  v_maintenance := round(v_gross * 0.20,8);
  v_unlock := round(v_gross * 0.10,8);
  v_net := v_gross - v_maintenance;

  -- Reserve the full gross US before the separate unlock payment is requested.
  update public.wallets
  set balance_us=balance_us-p_gross_amount_us,updated_at=now()
  where id=v_wallet.id
  returning * into v_wallet;

  insert into public.cash_payout_requests(
    player_id,asset_code,network,amount,destination_address,status,
    gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,idempotency_key,reserved_at
  ) values (
    p_player_id,'USDT',p_network,v_net,p_destination_address,'under_review',
    p_gross_amount_us,v_maintenance,v_unlock,'pending',p_idempotency_key,now()
  ) returning id into v_id;

  insert into public.ledger_entries(
    player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata
  ) values (
    p_player_id,'withdrawal_hold',p_gross_amount_us,v_wallet.balance_us,
    'Reserva de retiro · '||v_id::text,'payout-hold:'||v_id::text,
    jsonb_build_object('payout_id',v_id,'gross_us',p_gross_amount_us,
      'gross_usdt',v_gross,'maintenance_fee_usdt',v_maintenance,
      'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,'reserved_at',now())
  );

  return jsonb_build_object('status','awaiting_unlock_payment','payout_id',v_id,
    'gross_amount_us',p_gross_amount_us,'gross_amount_usdt',v_gross,
    'maintenance_fee_usdt',v_maintenance,'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,
    'unlock_status','pending','reserved',true,'balance_after_us',v_wallet.balance_us);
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
  v_cfg public.treasury_config%rowtype;
  v_recipient text;
  v_contract text;
  v_min_confirmations integer;
begin
  select * into v_req from public.cash_payout_requests
    where id=p_payout_id and player_id=p_player_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.status<>'under_review' or v_req.unlock_status<>'pending' then
    raise exception 'La solicitud no está esperando verificación de desbloqueo'; end if;
  if v_req.reserved_at is null then
    raise exception 'La solicitud no tiene una reserva de saldo válida'; end if;
  if p_tx_hash is null or (p_tx_hash !~ '^[0-9a-fA-F]{64}$' and p_tx_hash !~ '^0x[0-9a-fA-F]{64}$') then
    raise exception 'TXID de desbloqueo no válido'; end if;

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
     or p_confirmations is null or p_confirmations<v_min_confirmations
     or coalesce(p_verification_source,'') not in ('trongrid_solidified_trc20','bsc_json_rpc_receipt')
     or (v_req.network='TRC20' and p_verification_source<>'trongrid_solidified_trc20')
     or (v_req.network='BEP20' and p_verification_source<>'bsc_json_rpc_receipt') then
    raise exception 'La evidencia de desbloqueo no coincide con la solicitud o no está confirmada';
  end if;

  -- Balance was already reserved at request creation; do not debit it twice.
  update public.cash_payout_requests set status='requested',unlock_status='verified',
    unlock_tx_hash=lower(p_tx_hash),unlock_verified_at=now(),unlock_evidence=p_evidence,
    updated_at=now()
  where id=v_req.id;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(null,'payout_unlock_verified','payout',v_req.id,
    jsonb_build_object('player_id',p_player_id,'unlock_tx_hash',lower(p_tx_hash),
      'network',v_req.network,'unlock_fee_usdt',v_req.unlock_fee_usdt,
      'gross_us_reserved_at',v_req.reserved_at));

  return jsonb_build_object('status','requested','payout_id',v_req.id,
    'reserved_us',v_req.gross_amount_us,'net_amount_usdt',v_req.amount,'unlock_verified',true,
    'reservation_previously_recorded',true);
end;
$function$;

revoke all on function public.impetu_create_payout_request(uuid,bigint,text,text,text) from public,anon,authenticated;
revoke all on function public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.impetu_create_payout_request(uuid,bigint,text,text,text) to service_role;
grant execute on function public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) to service_role;

commit;