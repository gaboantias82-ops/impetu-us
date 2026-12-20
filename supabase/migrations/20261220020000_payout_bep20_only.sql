-- ÍMPETU US · Endurecer todas las RPC financieras a una única red admitida.
-- Los registros existentes en las colas de tesorería se comprobaron en cero antes del cambio.

CREATE OR REPLACE FUNCTION public.impetu_create_payout_request(
  p_player_id uuid,
  p_gross_amount_us bigint,
  p_network text,
  p_destination_address text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if p_network is distinct from 'BEP20' then raise exception 'La única red admitida es BEP20'; end if;
  if p_destination_address is null or p_destination_address !~ '^0x[0-9a-fA-F]{40}$' then
    raise exception 'Dirección BEP20 no válida';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key)<16 or length(p_idempotency_key)>120 then
    raise exception 'Clave de solicitud no válida';
  end if;

  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found then raise exception 'Billetera del jugador no encontrada'; end if;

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

  update public.wallets set balance_us=balance_us-p_gross_amount_us,updated_at=now()
    where id=v_wallet.id returning * into v_wallet;

  insert into public.cash_payout_requests(
    player_id,asset_code,network,amount,destination_address,status,
    gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,idempotency_key,reserved_at
  ) values (
    p_player_id,'USDT','BEP20',v_net,p_destination_address,'under_review',
    p_gross_amount_us,v_maintenance,v_unlock,'pending',p_idempotency_key,now()
  ) returning id into v_id;

  insert into public.ledger_entries(
    player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata
  ) values (
    p_player_id,'withdrawal_hold',p_gross_amount_us,v_wallet.balance_us,
    'Reserva de retiro · '||v_id::text,'payout-hold:'||v_id::text,
    jsonb_build_object('payout_id',v_id,'gross_us',p_gross_amount_us,
      'gross_usdt',v_gross,'maintenance_fee_usdt',v_maintenance,
      'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,'reserved_at',now(),'network','BEP20')
  );

  return jsonb_build_object('status','awaiting_unlock_payment','payout_id',v_id,
    'gross_amount_us',p_gross_amount_us,'gross_amount_usdt',v_gross,
    'maintenance_fee_usdt',v_maintenance,'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,
    'unlock_status','pending','reserved',true,'balance_after_us',v_wallet.balance_us);
end;
$function$;

CREATE OR REPLACE FUNCTION public.impetu_admin_review_payout(
  p_admin_user_id uuid,
  p_payout_id uuid,
  p_action text,
  p_note text DEFAULT NULL::text,
  p_transaction_hash text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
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
  if v_req.network <> 'BEP20' then raise exception 'La única red admitida es BEP20'; end if;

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
      raise exception 'TXID BEP20 de pago no válido';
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
    jsonb_build_object('player_id',v_req.player_id,'network','BEP20','amount_usdt',v_req.amount,
      'gross_amount_us',v_req.gross_amount_us,'maintenance_fee_usdt',v_req.maintenance_fee_usdt,
      'unlock_fee_usdt',v_req.unlock_fee_usdt,'transaction_hash',case when p_action='paid' then lower(p_transaction_hash) else null end,
      'note',left(p_note,1000)));
  return jsonb_build_object('status',case when p_action='paid' then 'paid' when p_action='approve' then 'approved' else 'rejected' end,
    'payout_id',v_req.id,'amount_usdt',v_req.amount);
end;
$function$;

CREATE OR REPLACE FUNCTION public.impetu_admin_refund_payout_unlock(
  p_admin_user_id uuid,
  p_payout_id uuid,
  p_transaction_hash text,
  p_note text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_req public.cash_payout_requests%rowtype;
  v_role text;
  v_hash text;
begin
  select role into v_role
  from public.admin_users
  where user_id=p_admin_user_id and is_active=true
    and role in ('super_admin','admin','finance');
  if not found then raise exception 'No autorizado para registrar reembolsos'; end if;

  select * into v_req from public.cash_payout_requests where id=p_payout_id for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.network <> 'BEP20' then raise exception 'La única red admitida es BEP20'; end if;
  if v_req.status <> 'rejected' then raise exception 'Solo se puede reembolsar el desbloqueo de un retiro rechazado'; end if;
  if v_req.unlock_status <> 'verified' then raise exception 'No existe un pago de desbloqueo verificado que reembolsar'; end if;
  if v_req.unlock_refund_status <> 'pending' then raise exception 'El reembolso ya fue registrado o no corresponde'; end if;

  v_hash := lower(trim(p_transaction_hash));
  if v_hash is null or v_hash !~ '^0x[0-9a-f]{64}$' then raise exception 'TXID BEP20 de reembolso no válido'; end if;

  update public.cash_payout_requests
  set unlock_refund_status='refunded',unlock_refund_tx_hash=v_hash,
      unlock_refunded_at=now(),unlock_refund_note=left(p_note,1000),updated_at=now()
  where id=v_req.id;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'payout_unlock_refunded','payout',v_req.id,
    jsonb_build_object('player_id',v_req.player_id,'network','BEP20',
      'unlock_fee_usdt',v_req.unlock_fee_usdt,'unlock_tx_hash',v_req.unlock_tx_hash,
      'refund_tx_hash',v_hash,'note',left(p_note,1000),'manual_transfer_confirmed_by_admin',true));

  return jsonb_build_object('status','refunded','payout_id',v_req.id,
    'refund_amount_usdt',v_req.unlock_fee_usdt,'network','BEP20','refund_tx_hash',v_hash);
end;
$function$;
