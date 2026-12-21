alter table public.game_states
  add column if not exists purchased_energy integer not null default 0;
alter table public.game_states
  drop constraint if exists game_states_purchased_energy_check;
alter table public.game_states
  add constraint game_states_purchased_energy_check check (purchased_energy >= 0);

create table if not exists public.energy_purchase_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete restrict,
  network text not null default 'BEP20' check (network = 'BEP20'),
  amount_usdt numeric(12,2) not null default 1.00 check (amount_usdt = 1.00),
  energy_points integer not null default 100 check (energy_points = 100),
  tx_hash text not null unique check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','credited','rejected')),
  confirmations integer not null default 0 check (confirmations >= 0),
  verification_source text,
  verification_evidence jsonb not null default '{}'::jsonb,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  credited_at timestamptz,
  admin_note text,
  created_at timestamptz not null default now()
);

create index if not exists energy_purchase_requests_player_created_idx
  on public.energy_purchase_requests(player_id, created_at desc);
create index if not exists energy_purchase_requests_pending_idx
  on public.energy_purchase_requests(created_at)
  where status='pending';

alter table public.energy_purchase_requests enable row level security;
revoke all on public.energy_purchase_requests from anon, authenticated;
grant all on public.energy_purchase_requests to service_role;
grant select, update on public.game_states to service_role;

create or replace function public.impetu_create_energy_purchase_request(
  p_player_id uuid,
  p_tx_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player public.players%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_request public.energy_purchase_requests%rowtype;
  v_hash text;
begin
  v_hash := lower(trim(p_tx_hash));
  if v_hash !~ '^0x[0-9a-f]{64}$' then
    raise exception 'TXID BEP20 no válido';
  end if;
  select * into v_player from public.players where id=p_player_id and status='active';
  if not found then raise exception 'Jugador no activo'; end if;
  select * into v_cfg from public.treasury_config where id=true;
  if not found or not coalesce(v_cfg.energy_purchase_intake_enabled,false) then
    raise exception 'La recepción de compras de energía no está habilitada';
  end if;
  if v_cfg.bep20_address is null or v_cfg.bep20_address !~* '^0x[0-9a-f]{40}$' then
    raise exception 'La dirección BEP20 de Tesorería no está configurada';
  end if;
  insert into public.energy_purchase_requests(player_id,network,amount_usdt,energy_points,tx_hash)
  values (p_player_id,'BEP20',1.00,100,v_hash)
  returning * into v_request;
  return jsonb_build_object('id',v_request.id,'status',v_request.status,
    'amount_usdt',v_request.amount_usdt,'energy_points',v_request.energy_points,
    'network',v_request.network,'created_at',v_request.created_at);
exception
  when unique_violation then
    raise exception 'Este TXID ya fue registrado y no puede reutilizarse';
end;
$$;

create or replace function public.impetu_review_energy_purchase(
  p_admin_user_id uuid,
  p_request_id uuid,
  p_approve boolean,
  p_confirmations integer,
  p_verification_source text,
  p_verification_evidence jsonb,
  p_admin_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin public.admin_users%rowtype;
  v_cfg public.treasury_config%rowtype;
  v_request public.energy_purchase_requests%rowtype;
begin
  select * into v_admin from public.admin_users
   where user_id=p_admin_user_id and is_active=true
     and role in ('super_admin','admin','finance');
  if not found then raise exception 'Administrador no autorizado'; end if;

  select * into v_request from public.energy_purchase_requests
   where id=p_request_id for update;
  if not found then raise exception 'Compra de energía no encontrada'; end if;
  if v_request.status <> 'pending' then raise exception 'La compra ya fue procesada'; end if;

  if not p_approve then
    update public.energy_purchase_requests
       set status='rejected', reviewed_by=p_admin_user_id,
           reviewed_at=now(), admin_note=left(p_admin_note,1000)
     where id=p_request_id returning * into v_request;
    insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
    values(p_admin_user_id,'energy_purchase_rejected','energy_purchase_request',p_request_id,
      jsonb_build_object('tx_hash',v_request.tx_hash,'amount_usdt',v_request.amount_usdt));
    return jsonb_build_object('id',v_request.id,'status',v_request.status);
  end if;

  select * into v_cfg from public.treasury_config where id=true;
  if not found then raise exception 'Configuración de Tesorería no disponible'; end if;
  if coalesce(p_confirmations,0) < v_cfg.min_bep20_confirmations then
    raise exception 'Confirmaciones BEP20 insuficientes';
  end if;
  if p_verification_source <> 'bsc_json_rpc_receipt'
     or lower(coalesce(p_verification_evidence->>'network','')) <> 'bep20'
     or lower(coalesce(p_verification_evidence->>'txHash','')) <> lower(v_request.tx_hash)
     or lower(coalesce(p_verification_evidence->>'recipient','')) <> lower(v_cfg.bep20_address)
     or coalesce((p_verification_evidence->>'amount')::numeric,0) <> v_request.amount_usdt
     or coalesce((p_verification_evidence->>'confirmations')::integer,0) < v_cfg.min_bep20_confirmations then
    raise exception 'La evidencia blockchain no coincide con esta compra';
  end if;

  insert into public.game_states(player_id) values(v_request.player_id)
  on conflict(player_id) do nothing;
  update public.game_states
     set purchased_energy=purchased_energy+v_request.energy_points, updated_at=now()
   where player_id=v_request.player_id;

  update public.energy_purchase_requests
     set status='credited', confirmations=p_confirmations,
         verification_source=p_verification_source,
         verification_evidence=coalesce(p_verification_evidence,'{}'::jsonb),
         reviewed_by=p_admin_user_id, reviewed_at=now(), credited_at=now(),
         admin_note=left(p_admin_note,1000)
   where id=p_request_id returning * into v_request;

  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details)
  values(p_admin_user_id,'energy_purchase_approved','energy_purchase_request',p_request_id,
    jsonb_build_object('player_id',v_request.player_id,'tx_hash',v_request.tx_hash,
      'amount_usdt',v_request.amount_usdt,'energy_points',v_request.energy_points,
      'confirmations',p_confirmations));
  return jsonb_build_object('id',v_request.id,'status',v_request.status,
    'energy_points',v_request.energy_points,'confirmations',v_request.confirmations);
end;
$$;

create or replace function public.impetu_claim_purchased_energy(p_player_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_state public.game_states%rowtype; v_apply integer;
begin
  insert into public.game_states(player_id) values(p_player_id)
  on conflict(player_id) do nothing;
  select * into v_state from public.game_states where player_id=p_player_id for update;
  if not found then raise exception 'Estado de energía no disponible'; end if;
  v_apply := least(v_state.purchased_energy,greatest(0,100-v_state.energy));
  update public.game_states set energy=energy+v_apply,
    purchased_energy=purchased_energy-v_apply,updated_at=now()
   where player_id=p_player_id returning * into v_state;
  return jsonb_build_object('applied',v_apply,'energy',v_state.energy,
    'purchased_energy',v_state.purchased_energy);
end;
$$;

revoke all on function public.impetu_create_energy_purchase_request(uuid,text) from public,anon,authenticated;
revoke all on function public.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.impetu_claim_purchased_energy(uuid) from public,anon,authenticated;
grant execute on function public.impetu_create_energy_purchase_request(uuid,text) to service_role;
grant execute on function public.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) to service_role;
grant execute on function public.impetu_claim_purchased_energy(uuid) to service_role;
