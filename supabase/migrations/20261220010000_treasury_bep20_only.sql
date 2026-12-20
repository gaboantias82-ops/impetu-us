-- ÍMPETU US · Tesorería exclusivamente BEP20.
-- Los registros de depósitos, retiros y claims de red antigua se comprobaron en cero antes de esta migración.
-- Se conservan las tablas y la trazabilidad; solo se eliminan columnas y rutas de red ya retiradas.

CREATE OR REPLACE FUNCTION public.impetu_confirm_payout_unlock(
  p_player_id uuid,
  p_payout_id uuid,
  p_tx_hash text,
  p_confirmations integer,
  p_verification_source text,
  p_evidence jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_recipient text;
  v_contract text := '0x55d398326f99059fF775485246999027B3197955';
  v_min_confirmations integer;
begin
  select * into v_req from public.cash_payout_requests
    where id=p_payout_id and player_id=p_player_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.network <> 'BEP20' then raise exception 'La única red admitida es BEP20'; end if;
  if v_req.status<>'under_review' or v_req.unlock_status<>'pending' then
    raise exception 'La solicitud no está esperando verificación de desbloqueo'; end if;
  if v_req.reserved_at is null then
    raise exception 'La solicitud no tiene una reserva de saldo válida'; end if;
  if p_tx_hash is null or (p_tx_hash !~ '^[0-9a-fA-F]{64}$' and p_tx_hash !~ '^0x[0-9a-fA-F]{64}$') then
    raise exception 'TXID de desbloqueo no válido'; end if;

  select * into v_cfg from public.treasury_config where id=true;
  if not found then raise exception 'Configuración de tesorería no disponible'; end if;
  v_recipient := v_cfg.bep20_address;
  v_min_confirmations := v_cfg.min_bep20_confirmations;

  if coalesce((p_evidence->>'verified')::boolean,false) is not true
     or lower(p_evidence->>'txHash') IS DISTINCT FROM lower(p_tx_hash)
     or p_evidence->>'network' IS DISTINCT FROM 'BEP20'
     or lower(p_evidence->>'recipient') IS DISTINCT FROM lower(v_recipient)
     or lower(p_evidence->>'tokenContract') IS DISTINCT FROM lower(v_contract)
     or coalesce((p_evidence->>'amount')::numeric,-1)<>v_req.unlock_fee_usdt
     or coalesce((p_evidence->>'confirmations')::integer,0)<v_min_confirmations
     or p_confirmations is null or p_confirmations<v_min_confirmations
     or coalesce(p_verification_source,'')<>'bsc_json_rpc_receipt' then
    raise exception 'La evidencia de desbloqueo no coincide con la solicitud o no está confirmada';
  end if;

  -- El saldo ya quedó reservado al crear la solicitud; no se descuenta por segunda vez.
  update public.cash_payout_requests set status='requested',unlock_status='verified',
    unlock_tx_hash=lower(p_tx_hash),unlock_verified_at=now(),unlock_evidence=p_evidence,
    updated_at=now()
  where id=v_req.id;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(null,'payout_unlock_verified','payout',v_req.id,
    jsonb_build_object('player_id',p_player_id,'unlock_tx_hash',lower(p_tx_hash),
      'network','BEP20','unlock_fee_usdt',v_req.unlock_fee_usdt,
      'gross_us_reserved_at',v_req.reserved_at));

  return jsonb_build_object('status','requested','payout_id',v_req.id,
    'reserved_us',v_req.gross_amount_us,'net_amount_usdt',v_req.amount,'unlock_verified',true,
    'reservation_previously_recorded',true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.impetu_review_deposit(
  p_admin_user_id uuid,
  p_deposit_id uuid,
  p_approve boolean,
  p_confirmations integer DEFAULT 0,
  p_verification_source text DEFAULT NULL::text,
  p_verification_evidence jsonb DEFAULT '{}'::jsonb,
  p_admin_note text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 v_req public.deposit_requests%rowtype;
 v_wallet public.cash_wallets%rowtype;
 v_cfg public.treasury_config%rowtype;
 v_ledger_id uuid;
 v_min_confirmations integer;
begin
 if p_admin_user_id is null or not exists(
  select 1 from public.admin_users where user_id=p_admin_user_id and is_active=true and role in('super_admin','admin','finance')
 ) then raise exception 'No autorizado para revisar depósitos'; end if;
 select * into v_req from public.deposit_requests where id=p_deposit_id for update;
 if not found then raise exception 'Solicitud de depósito no encontrada'; end if;
 if v_req.status<>'pending' then raise exception 'La solicitud ya fue procesada'; end if;

 if not p_approve then
  update public.deposit_requests set status='rejected',reviewed_by=p_admin_user_id,reviewed_at=now(),
   admin_note=left(p_admin_note,1000),verification_source='admin_rejection'
   where id=p_deposit_id;
  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'deposit_rejected','deposit',p_deposit_id,
   jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash));
  return jsonb_build_object('status','rejected','deposit_id',p_deposit_id);
 end if;

 if v_req.network <> 'BEP20' then raise exception 'La única red admitida es BEP20'; end if;
 select * into v_cfg from public.treasury_config where id=true;
 if not found then raise exception 'Configuración de tesorería no disponible'; end if;
 v_min_confirmations:=v_cfg.min_bep20_confirmations;
 if p_confirmations is null or p_confirmations<v_min_confirmations then raise exception 'Confirmaciones insuficientes'; end if;
 if coalesce(p_verification_source,'')<>'bsc_json_rpc_receipt' then
   raise exception 'Fuente blockchain no autorizada';
 end if;
 if coalesce((p_verification_evidence->>'verified')::boolean,false) is not true
   or (p_verification_evidence->>'txHash') is distinct from v_req.tx_hash
   or (p_verification_evidence->>'network') is distinct from 'BEP20'
   or lower(p_verification_evidence->>'recipient') is distinct from lower(v_cfg.bep20_address)
   or lower(p_verification_evidence->>'tokenContract') is distinct from lower('0x55d398326f99059fF775485246999027B3197955')
   or coalesce((p_verification_evidence->>'amount')::numeric,-1)<>v_req.amount_usdt
   or coalesce((p_verification_evidence->>'confirmations')::integer,-1)<p_confirmations then
   raise exception 'Evidencia blockchain incompleta o inconsistente';
 end if;
 if v_req.amount_usdt is null or v_req.amount_usdt<=0 then raise exception 'Importe USDT no válido'; end if;

 insert into public.cash_wallets(player_id,asset_code,available_balance,pending_balance)
 values(v_req.player_id,'USDT',0,0) on conflict(player_id,asset_code) do nothing;
 select * into v_wallet from public.cash_wallets where player_id=v_req.player_id and asset_code='USDT' for update;
 if not found then raise exception 'No se pudo bloquear la billetera USDT'; end if;

 update public.cash_wallets set available_balance=available_balance+v_req.amount_usdt,updated_at=now()
 where id=v_wallet.id returning * into v_wallet;
 insert into public.cash_ledger_entries(player_id,asset_code,direction,bucket,amount,entry_type,
  reference_type,reference_id,idempotency_key,description,metadata)
 values(v_req.player_id,'USDT','credit','available',v_req.amount_usdt,'deposit_received','deposit',v_req.id,
  'usdt-deposit:'||v_req.id::text,'Depósito USDT verificado · BEP20',
  jsonb_build_object('network','BEP20','tx_hash',v_req.tx_hash,'amount_usdt',v_req.amount_usdt,
   'confirmations',p_confirmations,'verification_source',p_verification_source,'evidence',p_verification_evidence))
 returning id into v_ledger_id;

 update public.deposit_requests set status='approved',credited_amount_usdt=v_req.amount_usdt,
  credited_ledger_entry_id=v_ledger_id,reviewed_by=p_admin_user_id,reviewed_at=now(),
  verified_confirmations=p_confirmations,verified_at=now(),verification_source=p_verification_source,
  verification_evidence=p_verification_evidence,admin_note=left(p_admin_note,1000)
 where id=p_deposit_id;
 insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
 values(p_admin_user_id,'deposit_approved','deposit',p_deposit_id,
  jsonb_build_object('network','BEP20','tx_hash',v_req.tx_hash,'amount_usdt',v_req.amount_usdt,
   'cash_ledger_entry_id',v_ledger_id,'confirmations',p_confirmations,'verification_source',p_verification_source));
 return jsonb_build_object('status','approved','deposit_id',p_deposit_id,'credited_amount_usdt',v_req.amount_usdt,
  'cash_ledger_entry_id',v_ledger_id,'available_balance',v_wallet.available_balance);
end;
$function$;

ALTER TABLE public.deposit_requests DROP CONSTRAINT IF EXISTS deposit_requests_network_check;
ALTER TABLE public.deposit_requests ADD CONSTRAINT deposit_requests_network_bep20_check CHECK (network = 'BEP20');

ALTER TABLE public.withdrawal_requests DROP CONSTRAINT IF EXISTS withdrawal_requests_network_check;
ALTER TABLE public.withdrawal_requests ADD CONSTRAINT withdrawal_requests_network_bep20_check CHECK (network = 'BEP20');

ALTER TABLE public.treasury_incoming_tx_claims DROP CONSTRAINT IF EXISTS treasury_incoming_tx_claims_network_check;
ALTER TABLE public.treasury_incoming_tx_claims ADD CONSTRAINT treasury_incoming_tx_claims_network_bep20_check CHECK (network = 'BEP20');

ALTER TABLE public.cash_payout_requests ADD CONSTRAINT cash_payout_requests_network_bep20_check CHECK (network = 'BEP20');

ALTER TABLE public.treasury_config DROP COLUMN IF EXISTS trc20_address;
ALTER TABLE public.treasury_config DROP COLUMN IF EXISTS min_trc20_confirmations;
