CREATE OR REPLACE FUNCTION public.impetu_create_payout_request(
  p_player_id uuid,
  p_gross_amount_us bigint,
  p_network text,
  p_destination_address text,
  p_idempotency_key text
)
RETURNS jsonb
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
  -- El desbloqueo se paga por separado, pero forma parte del reparto del bruto:
  -- neto recibido = bruto - mantenimiento - desbloqueo. No se vuelve a descontar del saldo.
  v_net := v_gross - v_maintenance - v_unlock;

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
