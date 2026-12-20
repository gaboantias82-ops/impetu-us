begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
alter table public.treasury_config add column if not exists energy_purchase_intake_enabled boolean not null default false;
alter table public.game_states add column if not exists purchased_energy integer not null default 0;
alter table public.game_states drop constraint if exists game_states_purchased_energy_nonnegative;
alter table public.game_states add constraint game_states_purchased_energy_nonnegative check (purchased_energy >= 0);
create table if not exists public.energy_purchase_requests (
 id uuid primary key default gen_random_uuid(), player_id uuid not null references public.players(id) on delete restrict,
 network text not null default 'BEP20' check(network='BEP20'), amount_usdt numeric(18,6) not null default 1 check(amount_usdt=1),
 energy_points integer not null default 100 check(energy_points=100), tx_hash text not null,
 status text not null default 'pending' check(status in ('pending','credited','rejected')),
 verified_confirmations integer, verification_source text, verification_evidence jsonb not null default '{}'::jsonb,
 reviewed_by uuid references auth.users(id), reviewed_at timestamptz, credited_at timestamptz, admin_note text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists energy_purchase_requests_network_hash_uidx on public.energy_purchase_requests(network,lower(tx_hash));
create index if not exists energy_purchase_requests_player_created_idx on public.energy_purchase_requests(player_id,created_at desc);
create index if not exists energy_purchase_requests_status_created_idx on public.energy_purchase_requests(status,created_at);
alter table public.energy_purchase_requests enable row level security;
revoke all on public.energy_purchase_requests from public,anon,authenticated;
grant select,insert,update on public.energy_purchase_requests to service_role;
alter table public.treasury_incoming_tx_claims drop constraint if exists treasury_incoming_tx_claims_purpose_check;
alter table public.treasury_incoming_tx_claims add constraint treasury_incoming_tx_claims_purpose_check check(purpose=any(array['deposit','payout_unlock','energy_purchase']));
create or replace function private.impetu_create_energy_purchase_request(p_player_id uuid,p_tx_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_enabled boolean; v_count integer; v_req public.energy_purchase_requests%rowtype;
begin
 if p_player_id is null or p_tx_hash is null or p_tx_hash !~ '^0x[0-9a-fA-F]{64}$' then raise exception 'TXID BEP20 no válido'; end if;
 if not exists(select 1 from public.players where id=p_player_id and status='active') then raise exception 'Jugador no activo'; end if;
 select energy_purchase_intake_enabled into v_enabled from public.treasury_config where id=true;
 if coalesce(v_enabled,false) is not true then raise exception 'La compra de energía todavía no está habilitada para recepción de pagos.'; end if;
 select count(*) into v_count from public.energy_purchase_requests where player_id=p_player_id and created_at>now()-interval '15 minutes';
 if v_count>=5 then raise exception 'Límite temporal alcanzado. Inténtalo más tarde.'; end if;
 if exists(select 1 from public.deposit_requests where network='BEP20' and lower(tx_hash)=lower(p_tx_hash)) then raise exception 'Este TXID ya está registrado en otra operación de tesorería.'; end if;
 if exists(select 1 from public.treasury_incoming_tx_claims where network='BEP20' and lower(tx_hash)=lower(p_tx_hash)) then raise exception 'Este TXID ya fue utilizado.'; end if;
 insert into public.energy_purchase_requests(player_id,network,amount_usdt,energy_points,tx_hash) values(p_player_id,'BEP20',1,100,lower(p_tx_hash)) returning * into v_req;
 return jsonb_build_object('id',v_req.id,'status',v_req.status,'network',v_req.network,'amount_usdt',v_req.amount_usdt,'energy_points',v_req.energy_points,'tx_hash',v_req.tx_hash,'created_at',v_req.created_at);
exception when unique_violation then raise exception 'Este TXID ya fue registrado.';
end; $$;
create or replace function private.impetu_review_energy_purchase(p_admin_user_id uuid,p_request_id uuid,p_approve boolean,p_confirmations integer default 0,p_verification_source text default null,p_verification_evidence jsonb default '{}'::jsonb,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_req public.energy_purchase_requests%rowtype; v_cfg public.treasury_config%rowtype; v_reserve integer;
begin
 if p_admin_user_id is null or not exists(select 1 from public.admin_users where user_id=p_admin_user_id and is_active=true and role in('super_admin','admin','finance')) then raise exception 'No autorizado para revisar compras de energía'; end if;
 select * into v_req from public.energy_purchase_requests where id=p_request_id for update;
 if not found then raise exception 'Solicitud de compra de energía no encontrada'; end if;
 if v_req.status<>'pending' then raise exception 'La solicitud ya fue procesada'; end if;
 if not p_approve then
  update public.energy_purchase_requests set status='rejected',reviewed_by=p_admin_user_id,reviewed_at=now(),admin_note=left(coalesce(p_admin_note,''),1000),updated_at=now() where id=p_request_id;
  insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details) values(p_admin_user_id,'energy_purchase_rejected','energy_purchase',p_request_id::text,jsonb_build_object('tx_hash',v_req.tx_hash,'amount_usdt',v_req.amount_usdt));
  return jsonb_build_object('status','rejected','request_id',p_request_id);
 end if;
 select * into v_cfg from public.treasury_config where id=true;
 if not found then raise exception 'Configuración de tesorería no disponible'; end if;
 if p_confirmations is null or p_confirmations<v_cfg.min_bep20_confirmations then raise exception 'Confirmaciones BEP20 insuficientes'; end if;
 if p_verification_source is distinct from 'bsc_json_rpc_receipt' or coalesce((p_verification_evidence->>'verified')::boolean,false) is not true
  or lower(p_verification_evidence->>'txHash') is distinct from lower(v_req.tx_hash)
  or p_verification_evidence->>'network' is distinct from 'BEP20'
  or lower(p_verification_evidence->>'recipient') is distinct from lower(v_cfg.bep20_address)
  or lower(p_verification_evidence->>'tokenContract') is distinct from lower('0x55d398326f99059fF775485246999027B3197955')
  or coalesce((p_verification_evidence->>'amount')::numeric,-1)<>1
  or coalesce((p_verification_evidence->>'confirmations')::integer,-1)<v_cfg.min_bep20_confirmations
  or nullif(p_verification_evidence->>'blockNumber','') is null
  or p_verification_evidence->>'verificationSource' is distinct from 'bsc_json_rpc_receipt'
 then raise exception 'Evidencia blockchain BEP20 incompleta o inconsistente'; end if;
 insert into public.treasury_incoming_tx_claims(network,tx_hash,purpose,reference_id) values('BEP20',lower(v_req.tx_hash),'energy_purchase',v_req.id);
 insert into public.game_states(player_id) values(v_req.player_id) on conflict(player_id) do nothing;
 update public.game_states set purchased_energy=purchased_energy+v_req.energy_points,updated_at=now() where player_id=v_req.player_id returning purchased_energy into v_reserve;
 update public.energy_purchase_requests set status='credited',verified_confirmations=p_confirmations,verification_source=p_verification_source,verification_evidence=coalesce(p_verification_evidence,'{}'::jsonb),reviewed_by=p_admin_user_id,reviewed_at=now(),credited_at=now(),admin_note=left(coalesce(p_admin_note,''),1000),updated_at=now() where id=p_request_id;
 insert into public.admin_audit_logs(actor_user_id,action,target_type,target_id,details) values(p_admin_user_id,'energy_purchase_credited','energy_purchase',p_request_id::text,jsonb_build_object('player_id',v_req.player_id,'tx_hash',v_req.tx_hash,'amount_usdt',1,'energy_points',100,'reserve_after',v_reserve,'confirmations',p_confirmations,'verification_source',p_verification_source));
 return jsonb_build_object('status','credited','request_id',p_request_id,'energy_points',v_req.energy_points,'purchased_energy_reserve',v_reserve);
end; $$;
create or replace function private.impetu_claim_purchased_energy(p_player_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_state public.game_states%rowtype; v_applied integer;
begin
 if p_player_id is null then raise exception 'Jugador no válido'; end if;
 insert into public.game_states(player_id) values(p_player_id) on conflict(player_id) do nothing;
 select * into v_state from public.game_states where player_id=p_player_id for update;
 v_applied:=least(greatest(0,100-v_state.energy),v_state.purchased_energy);
 if v_applied>0 then update public.game_states set energy=energy+v_applied,purchased_energy=purchased_energy-v_applied,energy_updated_at=now(),updated_at=now() where player_id=p_player_id returning * into v_state; end if;
 return jsonb_build_object('energy',v_state.energy,'purchased_energy',v_state.purchased_energy,'applied',v_applied);
end; $$;
revoke all on function private.impetu_create_energy_purchase_request(uuid,text) from public,anon,authenticated;
revoke all on function private.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) from public,anon,authenticated;
revoke all on function private.impetu_claim_purchased_energy(uuid) from public,anon,authenticated;
grant execute on function private.impetu_create_energy_purchase_request(uuid,text) to service_role;
grant execute on function private.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) to service_role;
grant execute on function private.impetu_claim_purchased_energy(uuid) to service_role;
