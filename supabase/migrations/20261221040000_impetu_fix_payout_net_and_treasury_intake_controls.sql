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
  -- El desbloqueo es una transferencia adicional e independiente.
  -- El neto del retiro se calcula solo después del mantenimiento.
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


-- ÍMPETU US checkpoint 037.17
CREATE OR REPLACE FUNCTION public.impetu_admin_set_treasury_intake(
  p_admin_user_id uuid, p_kind text, p_enabled boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_role text; v_deposits_before boolean; v_withdrawals_before boolean;
  v_deposits_after boolean; v_withdrawals_after boolean; v_action text;
BEGIN
  IF p_admin_user_id IS NULL OR (auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM p_admin_user_id) THEN
    RAISE EXCEPTION 'No autorizado para cambiar controles de tesorería';
  END IF;
  SELECT role INTO v_role FROM public.admin_users WHERE user_id=p_admin_user_id AND is_active=true;
  IF v_role IS NULL OR v_role NOT IN ('super_admin','admin') THEN
    RAISE EXCEPTION 'Solo super_admin o admin puede cambiar controles de tesorería';
  END IF;
  IF p_kind NOT IN ('deposits','withdrawals') OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Control o estado no válido';
  END IF;
  SELECT deposit_intake_enabled,withdrawal_intake_enabled
    INTO v_deposits_before,v_withdrawals_before
  FROM public.treasury_config WHERE id=true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Configuración de tesorería no disponible'; END IF;
  IF p_kind='deposits' THEN
    UPDATE public.treasury_config SET deposit_intake_enabled=p_enabled,updated_at=now() WHERE id=true;
    v_deposits_after:=p_enabled; v_withdrawals_after:=v_withdrawals_before;
    v_action:='treasury_deposit_intake_changed';
  ELSE
    UPDATE public.treasury_config SET withdrawal_intake_enabled=p_enabled,updated_at=now() WHERE id=true;
    v_deposits_after:=v_deposits_before; v_withdrawals_after:=p_enabled;
    v_action:='treasury_withdrawal_intake_changed';
  END IF;
  INSERT INTO public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  VALUES(p_admin_user_id,v_action,'treasury_config','singleton',jsonb_build_object(
    'setting',p_kind,
    'previous_value',CASE WHEN p_kind='deposits' THEN v_deposits_before ELSE v_withdrawals_before END,
    'new_value',p_enabled,
    'deposit_intake_enabled',v_deposits_after,
    'withdrawal_intake_enabled',v_withdrawals_after,
    'auto_credit_enabled_changed',false,
    'admin_role',v_role
  ));
  RETURN jsonb_build_object('ok',true,'depositIntakeEnabled',v_deposits_after,
    'withdrawalIntakeEnabled',v_withdrawals_after,'changed',p_kind,'enabled',p_enabled);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.impetu_admin_set_treasury_intake(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.impetu_admin_set_treasury_intake(uuid,text,boolean) TO service_role;
