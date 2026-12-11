-- ÍMPETU US: manually recorded refund of a verified unlock payment after payout rejection.
begin;

alter table public.cash_payout_requests
  add column if not exists unlock_refund_status text not null default 'not_applicable',
  add column if not exists unlock_refund_tx_hash text,
  add column if not exists unlock_refunded_at timestamptz,
  add column if not exists unlock_refund_note text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.cash_payout_requests'::regclass
      and conname='cash_payout_unlock_refund_status_check'
  ) then
    alter table public.cash_payout_requests
      add constraint cash_payout_unlock_refund_status_check
      check (unlock_refund_status in ('not_applicable','pending','refunded'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.cash_payout_requests'::regclass
      and conname='cash_payout_unlock_refund_tx_check'
  ) then
    alter table public.cash_payout_requests
      add constraint cash_payout_unlock_refund_tx_check
      check (
        (unlock_refund_status <> 'refunded' and unlock_refund_tx_hash is null and unlock_refunded_at is null)
        or
        (unlock_refund_status = 'refunded' and unlock_refund_tx_hash is not null and unlock_refunded_at is not null)
      );
  end if;
end $$;

-- A verified unlock payment becomes refundable only if the payout is rejected.
update public.cash_payout_requests
set unlock_refund_status = case
  when unlock_status='verified' and status='rejected' then 'pending'
  else 'not_applicable'
end
where unlock_refund_status='not_applicable';

create or replace function public.impetu_mark_unlock_refund_pending()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $function$
begin
  if new.status='rejected' and new.unlock_status='verified'
     and new.unlock_refund_status='not_applicable' then
    update public.cash_payout_requests
    set unlock_refund_status='pending'
    where id=new.id;
  end if;
  return new;
end;
$function$;

drop trigger if exists cash_payout_unlock_refund_pending on public.cash_payout_requests;
create trigger cash_payout_unlock_refund_pending
after update of status on public.cash_payout_requests
for each row
when (new.status='rejected' and new.unlock_status='verified')
execute function public.impetu_mark_unlock_refund_pending();

create or replace function public.impetu_admin_refund_payout_unlock(
  p_admin_user_id uuid,
  p_payout_id uuid,
  p_transaction_hash text,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $function$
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

  select * into v_req
  from public.cash_payout_requests
  where id=p_payout_id
  for update;
  if not found then raise exception 'Solicitud de retiro no encontrada'; end if;
  if v_req.status <> 'rejected' then
    raise exception 'Solo se puede reembolsar el desbloqueo de un retiro rechazado';
  end if;
  if v_req.unlock_status <> 'verified' then
    raise exception 'No existe un pago de desbloqueo verificado que reembolsar';
  end if;
  if v_req.unlock_refund_status <> 'pending' then
    raise exception 'El reembolso ya fue registrado o no corresponde';
  end if;

  v_hash := lower(trim(p_transaction_hash));
  if v_req.network='TRC20' and v_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'TXID TRC20 de reembolso no válido';
  elsif v_req.network='BEP20' and v_hash !~ '^0x[0-9a-f]{64}$' then
    raise exception 'TXID BEP20 de reembolso no válido';
  end if;

  update public.cash_payout_requests
  set unlock_refund_status='refunded',
      unlock_refund_tx_hash=v_hash,
      unlock_refunded_at=now(),
      unlock_refund_note=left(p_note,1000),
      updated_at=now()
  where id=v_req.id;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'payout_unlock_refunded','payout',v_req.id,
    jsonb_build_object(
      'player_id',v_req.player_id,
      'network',v_req.network,
      'unlock_fee_usdt',v_req.unlock_fee_usdt,
      'unlock_tx_hash',v_req.unlock_tx_hash,
      'refund_tx_hash',v_hash,
      'note',left(p_note,1000),
      'manual_transfer_confirmed_by_admin',true
    ));

  return jsonb_build_object(
    'status','refunded',
    'payout_id',v_req.id,
    'refund_amount_usdt',v_req.unlock_fee_usdt,
    'network',v_req.network,
    'refund_tx_hash',v_hash
  );
end;
$function$;

revoke all on function public.impetu_admin_refund_payout_unlock(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.impetu_admin_refund_payout_unlock(uuid,uuid,text,text) to service_role;

commit;
