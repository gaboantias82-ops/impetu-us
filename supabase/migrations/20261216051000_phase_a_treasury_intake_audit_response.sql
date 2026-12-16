-- ÍMPETU US checkpoint 037.17
CREATE OR REPLACE FUNCTION public.impetu_admin_set_treasury_intake(
  p_admin_user_id uuid, p_kind text, p_enabled boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_role text; v_deposits_before boolean; v_withdrawals_before boolean;
  v_deposits_after boolean; v_withdrawals_after boolean; v_auto_credit_enabled boolean;
  v_action text;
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
  SELECT deposit_intake_enabled,withdrawal_intake_enabled,auto_credit_enabled
    INTO v_deposits_before,v_withdrawals_before,v_auto_credit_enabled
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
    'auto_credit_enabled',v_auto_credit_enabled,
    'auto_credit_enabled_changed',false,
    'admin_role',v_role
  ));
  RETURN jsonb_build_object('ok',true,'depositIntakeEnabled',v_deposits_after,
    'withdrawalIntakeEnabled',v_withdrawals_after,'autoCreditEnabled',v_auto_credit_enabled,
    'changed',p_kind,'enabled',p_enabled);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.impetu_admin_set_treasury_intake(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.impetu_admin_set_treasury_intake(uuid,text,boolean) TO service_role;
