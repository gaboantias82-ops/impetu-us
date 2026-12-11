-- Replace client-supplied verification flags with server-verified chain evidence.
begin;
-- Remove the legacy RPC that trusted client-supplied verification booleans.
drop function if exists public.impetu_review_deposit(uuid,uuid,boolean,boolean,boolean,boolean,integer,text);
alter table public.deposit_requests add column if not exists verification_evidence jsonb not null default '{}'::jsonb;

create or replace function public.impetu_review_deposit(
 p_admin_user_id uuid,
 p_deposit_id uuid,
 p_approve boolean,
 p_confirmations integer default 0,
 p_verification_source text default null,
 p_verification_evidence jsonb default '{}'::jsonb,
 p_admin_note text default null
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp
as $function$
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

 select * into v_cfg from public.treasury_config where id=true;
 if not found then raise exception 'Configuración de tesorería no disponible'; end if;
 v_min_confirmations:=case when v_req.network='TRC20' then v_cfg.min_trc20_confirmations else v_cfg.min_bep20_confirmations end;
 if p_confirmations is null or p_confirmations<v_min_confirmations then raise exception 'Confirmaciones insuficientes'; end if;
 if p_verification_source is null
   or (v_req.network='TRC20' and p_verification_source<>'trongrid_solidified_trc20')
   or (v_req.network='BEP20' and p_verification_source<>'bsc_json_rpc_receipt') then
   raise exception 'Fuente blockchain no autorizada para esta red';
 end if;
 if coalesce((p_verification_evidence->>'verified')::boolean,false) is not true
   or (p_verification_evidence->>'txHash') is distinct from v_req.tx_hash
   or (p_verification_evidence->>'network') is distinct from (case when v_req.network='TRC20' then 'TRC20' else 'BEP20' end)
   or (v_req.network='TRC20' and (p_verification_evidence->>'recipient') is distinct from v_cfg.trc20_address)
   or (v_req.network='BEP20' and lower(p_verification_evidence->>'recipient') is distinct from lower(v_cfg.bep20_address))
   or (v_req.network='TRC20' and (p_verification_evidence->>'tokenContract') is distinct from 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')
   or (v_req.network='BEP20' and lower(p_verification_evidence->>'tokenContract') is distinct from lower('0x55d398326f99059fF775485246999027B3197955'))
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
  'usdt-deposit:'||v_req.id::text,'Depósito USDT verificado · '||v_req.network,
  jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,'amount_usdt',v_req.amount_usdt,
   'confirmations',p_confirmations,'verification_source',p_verification_source,'evidence',p_verification_evidence))
 returning id into v_ledger_id;

 update public.deposit_requests set status='approved',credited_amount_usdt=v_req.amount_usdt,
  credited_ledger_entry_id=v_ledger_id,reviewed_by=p_admin_user_id,reviewed_at=now(),
  verified_confirmations=p_confirmations,verified_at=now(),verification_source=p_verification_source,
  verification_evidence=p_verification_evidence,admin_note=left(p_admin_note,1000)
 where id=p_deposit_id;
 insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
 values(p_admin_user_id,'deposit_approved','deposit',p_deposit_id,
  jsonb_build_object('network',v_req.network,'tx_hash',v_req.tx_hash,'amount_usdt',v_req.amount_usdt,
   'cash_ledger_entry_id',v_ledger_id,'confirmations',p_confirmations,'verification_source',p_verification_source));
 return jsonb_build_object('status','approved','deposit_id',p_deposit_id,'credited_amount_usdt',v_req.amount_usdt,
  'cash_ledger_entry_id',v_ledger_id,'available_balance',v_wallet.available_balance);
end;
$function$;

revoke all on function public.impetu_review_deposit(uuid,uuid,boolean,integer,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.impetu_review_deposit(uuid,uuid,boolean,integer,text,jsonb,text) to service_role;
commit;
