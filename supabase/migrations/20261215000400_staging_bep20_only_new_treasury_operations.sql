-- Reproducible staging migration: restrict all new treasury requests to BEP20.
-- Historical TRC20 rows are intentionally preserved for manual review.

CREATE OR REPLACE FUNCTION public.impetu_require_bep20_for_new_treasury_requests()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.network IS DISTINCT FROM 'BEP20' THEN
    RAISE EXCEPTION 'ÍMPETU US solo acepta BEP20 para nuevas operaciones.';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS deposit_requests_bep20_only_insert ON public.deposit_requests;
CREATE TRIGGER deposit_requests_bep20_only_insert
BEFORE INSERT ON public.deposit_requests
FOR EACH ROW
EXECUTE FUNCTION public.impetu_require_bep20_for_new_treasury_requests();

DROP TRIGGER IF EXISTS cash_payout_requests_bep20_only_insert ON public.cash_payout_requests;
CREATE TRIGGER cash_payout_requests_bep20_only_insert
BEFORE INSERT ON public.cash_payout_requests
FOR EACH ROW
EXECUTE FUNCTION public.impetu_require_bep20_for_new_treasury_requests();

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
DECLARE
  v_wallet public.wallets%rowtype;
  v_existing public.cash_payout_requests%rowtype;
  v_gross numeric(20,8);
  v_maintenance numeric(20,8);
  v_unlock numeric(20,8);
  v_net numeric(20,8);
  v_id uuid;
BEGIN
  IF p_player_id IS NULL OR p_gross_amount_us IS NULL OR p_gross_amount_us < 10000 OR mod(p_gross_amount_us,1000) <> 0 THEN
    RAISE EXCEPTION 'El retiro mínimo es 10 USDT brutos y debe expresarse en múltiplos de 1.000 US';
  END IF;
  IF p_network IS DISTINCT FROM 'BEP20' THEN
    RAISE EXCEPTION 'ÍMPETU US solo acepta BEP20 para nuevos retiros';
  END IF;
  IF p_destination_address !~ '^0x[0-9a-fA-F]{40}$' THEN
    RAISE EXCEPTION 'Dirección BEP20 no válida';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key)<16 OR length(p_idempotency_key)>120 THEN
    RAISE EXCEPTION 'Clave de solicitud no válida';
  END IF;

  SELECT * INTO v_wallet FROM public.wallets WHERE player_id=p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Billetera del jugador no encontrada'; END IF;

  SELECT * INTO v_existing FROM public.cash_payout_requests
  WHERE player_id=p_player_id AND idempotency_key=p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('status','existing','payout_id',v_existing.id,'amount_usdt',v_existing.amount,
      'gross_amount_us',v_existing.gross_amount_us,'maintenance_fee_usdt',v_existing.maintenance_fee_usdt,
      'unlock_fee_usdt',v_existing.unlock_fee_usdt,'unlock_status',v_existing.unlock_status,'reserved_at',v_existing.reserved_at);
  END IF;

  IF EXISTS(SELECT 1 FROM public.cash_payout_requests WHERE player_id=p_player_id AND status IN ('requested','under_review','approved','processing')) THEN
    RAISE EXCEPTION 'Ya tienes una solicitud de retiro en curso';
  END IF;
  IF v_wallet.balance_us < p_gross_amount_us THEN RAISE EXCEPTION 'Saldo US insuficiente para cubrir el importe bruto del retiro'; END IF;

  v_gross := p_gross_amount_us::numeric / 1000;
  v_maintenance := round(v_gross * 0.20,8);
  v_unlock := round(v_gross * 0.10,8);
  v_net := v_gross - v_maintenance;

  UPDATE public.wallets SET balance_us=balance_us-p_gross_amount_us,updated_at=now()
  WHERE id=v_wallet.id RETURNING * INTO v_wallet;

  INSERT INTO public.cash_payout_requests(player_id,asset_code,network,amount,destination_address,status,
    gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,idempotency_key,reserved_at)
  VALUES(p_player_id,'USDT',p_network,v_net,p_destination_address,'under_review',
    p_gross_amount_us,v_maintenance,v_unlock,'pending',p_idempotency_key,now()) RETURNING id INTO v_id;

  INSERT INTO public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
  VALUES(p_player_id,'withdrawal_hold',p_gross_amount_us,v_wallet.balance_us,'Reserva de retiro · '||v_id::text,
    'payout-hold:'||v_id::text,jsonb_build_object('payout_id',v_id,'gross_us',p_gross_amount_us,
      'gross_usdt',v_gross,'maintenance_fee_usdt',v_maintenance,'net_amount_usdt',v_net,'unlock_fee_usdt',v_unlock,'reserved_at',now()));

  RETURN jsonb_build_object('status','awaiting_unlock_payment','payout_id',v_id,'gross_amount_us',p_gross_amount_us,
    'gross_amount_usdt',v_gross,'maintenance_fee_usdt',v_maintenance,'net_amount_usdt',v_net,
    'unlock_fee_usdt',v_unlock,'unlock_status','pending','reserved',true,'balance_after_us',v_wallet.balance_us);
END;
$function$;
