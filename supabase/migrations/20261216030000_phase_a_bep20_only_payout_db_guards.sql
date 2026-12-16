-- Defense in depth: BEP20 is the only supported network for new payout lifecycle actions.
-- Historical records remain readable/rejectable, but cannot be unlocked, approved, paid, or refunded on TRC20.

CREATE OR REPLACE FUNCTION public.impetu_confirm_payout_unlock(
  p_player_id uuid, p_payout_id uuid, p_tx_hash text, p_confirmations integer,
  p_verification_source text, p_evidence jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_cfg public.treasury_config%rowtype;
begin
  select * into v_req from public.cash_payout_requests
    where id=p_payout_id and player_id=p_player_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.status<>'under_review' or v_req.unlock_status<>'pending' then
    raise exception 'La solicitud no está esperando verificación de desbloqueo';
  end if;
  if v_req.reserved_at is null then raise exception 'La solicitud no tiene una reserva de saldo válida'; end if;
  if v_req.network <> 'BEP20' then raise exception 'Solo se admite BEP20 para verificar desbloqueos nuevos'; end if;
  if p_tx_hash is null or p_tx_hash !~ '^0x[0-9a-fA-F]{64}$' then
    raise exception 'TXID BEP20 de desbloqueo no válido';
  end if;
  select * into v_cfg from public.treasury_config where id=true;
  if not found then raise exception 'Configuración de tesorería no disponible'; end if;
  if coalesce((p_evidence->>'verified')::boolean,false) is not true
    or lower(p_evidence->>'txHash')<>lower(p_tx_hash)
    or p_evidence->>'network'<>'BEP20'
    or lower(p_evidence->>'recipient')<>lower(v_cfg.bep20_address)
    or lower(p_evidence->>'tokenContract')<>'0x55d398326f99059ff775485246999027b3197955'
    or coalesce((p_evidence->>'amount')::numeric,-1)<>v_req.unlock_fee_usdt
    or coalesce((p_evidence->>'confirmations')::integer,0)<v_cfg.min_bep20_confirmations
    or p_confirmations is null or p_confirmations<v_cfg.min_bep20_confirmations
    or p_verification_source<>'bsc_json_rpc_receipt' then
    raise exception 'La evidencia BEP20 de desbloqueo no coincide o no está confirmada';
  end if;
  update public.cash_payout_requests set status='requested',unlock_status='verified',
    unlock_tx_hash=lower(p_tx_hash),unlock_verified_at=now(),unlock_evidence=p_evidence,updated_at=now()
    where id=v_req.id;
  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(null,'payout_unlock_verified','payout',v_req.id,jsonb_build_object(
    'player_id',p_player_id,'unlock_tx_hash',lower(p_tx_hash),'network','BEP20',
    'unlock_fee_usdt',v_req.unlock_fee_usdt,'gross_us_reserved_at',v_req.reserved_at));
  return jsonb_build_object('status','requested','payout_id',v_req.id,'reserved_us',v_req.gross_amount_us,
    'net_amount_usdt',v_req.amount,'unlock_verified',true,'reservation_previously_recorded',true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.impetu_admin_review_payout(
  p_admin_user_id uuid, p_payout_id uuid, p_action text,
  p_note text DEFAULT NULL::text, p_transaction_hash text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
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

  if p_action in ('approve','paid') and v_req.network <> 'BEP20' then
    raise exception 'No se puede aprobar ni pagar una solicitud de una red retirada; solo BEP20';
  end if;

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
    if p_transaction_hash is null or p_transaction_hash !~ '^0x[0-9a-fA-F]{64}$' then
      raise exception 'TXID BEP20 del pago manual no válido';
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
      'unlock_fee_usdt',v_req.unlock_fee_usdt,
      'transaction_hash',case when p_action='paid' then lower(p_transaction_hash) else null end,
      'note',left(p_note,1000)));
  return jsonb_build_object('status',case when p_action='paid' then 'paid' when p_action='approve' then 'approved' else 'rejected' end,
    'payout_id',v_req.id,'amount_usdt',v_req.amount);
end;
$function$;

CREATE OR REPLACE FUNCTION public.impetu_admin_refund_payout_unlock(
  p_admin_user_id uuid, p_payout_id uuid, p_transaction_hash text, p_note text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_role text;
  v_hash text;
begin
  select role into v_role from public.admin_users
  where user_id=p_admin_user_id and is_active=true and role in ('super_admin','admin','finance');
  if not found then raise exception 'No autorizado para registrar reembolsos'; end if;
  select * into v_req from public.cash_payout_requests where id=p_payout_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.status<>'rejected' then raise exception 'Solo se puede reembolsar el desbloqueo de un retiro rechazado'; end if;
  if v_req.unlock_status<>'verified' then raise exception 'No existe un pago de desbloqueo verificado que reembolsar'; end if;
  if v_req.unlock_refund_status<>'pending' then raise exception 'El reembolso ya fue registrado o no corresponde'; end if;
  if v_req.network <> 'BEP20' then raise exception 'Solo se registran reembolsos por BEP20'; end if;
  v_hash:=lower(trim(p_transaction_hash));
  if v_hash !~ '^0x[0-9a-f]{64}$' then raise exception 'TXID BEP20 de reembolso no válido'; end if;
  update public.cash_payout_requests set unlock_refund_status='refunded',unlock_refund_tx_hash=v_hash,
    unlock_refunded_at=now(),unlock_refund_note=left(p_note,1000),updated_at=now() where id=v_req.id;
  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'payout_unlock_refunded','payout',v_req.id,jsonb_build_object(
    'player_id',v_req.player_id,'network','BEP20','unlock_fee_usdt',v_req.unlock_fee_usdt,
    'unlock_tx_hash',v_req.unlock_tx_hash,'refund_tx_hash',v_hash,'note',left(p_note,1000),
    'manual_transfer_confirmed_by_admin',true));
  return jsonb_build_object('status','refunded','payout_id',v_req.id,'refund_amount_usdt',v_req.unlock_fee_usdt,
    'network','BEP20','refund_tx_hash',v_hash);
end;
$function$;

REVOKE ALL ON FUNCTION public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.impetu_admin_review_payout(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.impetu_admin_refund_payout_unlock(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.impetu_confirm_payout_unlock(uuid,uuid,text,integer,text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.impetu_admin_review_payout(uuid,uuid,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.impetu_admin_refund_payout_unlock(uuid,uuid,text,text) TO service_role;
