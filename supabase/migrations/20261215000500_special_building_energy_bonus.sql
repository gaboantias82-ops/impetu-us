create or replace function public.impetu_empire_operation(
  p_player_id uuid,
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_wallet public.wallets%rowtype;
  v_state public.game_states%rowtype;
  v_data jsonb;
  v_owned jsonb;
  v_ops jsonb;
  v_op jsonb;
  v_key text;
  v_item text;
  v_level integer;
  v_energy integer;
  v_energy_recovered integer := 0;
  v_energy_cost integer;
  v_hours integer;
  v_hours_done integer;
  v_pending bigint := 0;
  v_amount bigint := 0;
  v_balance bigint;
  v_last timestamptz;
  v_active boolean;
  v_special_owned jsonb;
  v_special_energy_per_hour integer := 0;
  v_special_last timestamptz;
  v_special_hours integer := 0;
  v_business jsonb := '{
    "foodcart":{"income":8},"delivery":{"income":10},"cafe":{"income":15},
    "garage":{"income":24},"studio":{"income":32},"gym":{"income":42},
    "fashion":{"income":55},"restaurant":{"income":70},"realty":{"income":90},
    "tech":{"income":115},"hotel":{"income":145},"tower":{"income":180}
  }'::jsonb;
begin
  if p_player_id is null or p_action not in ('empire_status','empire_toggle','empire_collect') then
    raise exception 'Acción del imperio no válida';
  end if;

  insert into public.game_states(player_id) values (p_player_id)
  on conflict (player_id) do nothing;

  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found then raise exception 'No existe la billetera del jugador'; end if;
  select * into v_state from public.game_states where player_id=p_player_id for update;

  if p_action='empire_collect' and p_request_id is not null and exists (
    select 1 from public.ledger_entries where idempotency_key=p_request_id
  ) then
    return jsonb_build_object(
      'balance_us',v_wallet.balance_us,'energy',v_state.energy,
      'state_data',coalesce(v_state.state_data,'{}'::jsonb),'amount',0,'duplicate',true
    );
  end if;

  v_energy := coalesce(v_state.energy,100);
  v_energy_recovered := least(
    100-v_energy,
    greatest(0,floor(extract(epoch from (now()-v_state.energy_updated_at))/300)::integer)
  );
  if v_energy_recovered>0 then v_energy := least(100,v_energy+v_energy_recovered); end if;

  v_data := coalesce(v_state.state_data,'{}'::jsonb);
  v_owned := coalesce(v_data->'empireOwned','{}'::jsonb);
  v_ops := coalesce(v_data->'empireOperations','{}'::jsonb);
  v_special_owned := coalesce(v_data->'specialOwned','{}'::jsonb);
  -- Megaproyectos aportan energía pasiva moderada: +1 a +2 por hora cada uno.
  v_special_energy_per_hour :=
      (case when coalesce((v_special_owned->>'mall')::boolean,false) then 1 else 0 end)
    + (case when coalesce((v_special_owned->>'sky')::boolean,false) then 1 else 0 end)
    + (case when coalesce((v_special_owned->>'lab')::boolean,false) then 2 else 0 end)
    + (case when coalesce((v_special_owned->>'airport')::boolean,false) then 2 else 0 end);
  v_special_last := coalesce(nullif(v_data->>'specialEnergyUpdatedAt','')::timestamptz,now());
  v_special_hours := least(168,greatest(0,floor(extract(epoch from (now()-v_special_last))/3600)::integer));
  if v_special_hours>0 and v_special_energy_per_hour>0 then
    v_energy := least(100,v_energy+(v_special_hours*v_special_energy_per_hour));
    v_data := jsonb_set(v_data,'{specialEnergyUpdatedAt}',to_jsonb(v_special_last+make_interval(hours=>v_special_hours)),true);
  elsif not (v_data ? 'specialEnergyUpdatedAt') then
    v_data := jsonb_set(v_data,'{specialEnergyUpdatedAt}',to_jsonb(now()),true);
  end if;

  -- Every full operating hour consumes one energy point per business level.
  for v_key,v_op in select key,value from jsonb_each(v_ops) order by key loop
    if coalesce((v_op->>'active')::boolean,false) then
      v_level := coalesce((v_owned->>v_key)::integer,0);
      if v_level<1 or not (v_business ? v_key) then
        v_ops := jsonb_set(v_ops,array[v_key],v_op||jsonb_build_object('active',false,'auto_paused',true),true);
        continue;
      end if;
      v_last := coalesce(nullif(v_op->>'last_processed_at','')::timestamptz,now());
      v_hours := least(24,greatest(0,floor(extract(epoch from (now()-v_last))/3600)::integer));
      if v_hours>0 then
        v_energy_cost := v_level*15;
        v_hours_done := least(v_hours, floor(v_energy/v_energy_cost)::integer);
        if v_hours_done>0 then
          v_energy := v_energy-(v_hours_done*v_energy_cost);
          v_pending := v_pending + ((v_business->v_key->>'income')::bigint*v_level*v_hours_done);
          v_op := v_op || jsonb_build_object(
            'last_processed_at',case when v_hours>=24 then now() else v_last+make_interval(hours=>v_hours_done) end,
            'auto_paused',false
          );
        end if;
        if v_hours_done<v_hours or v_energy<v_level*15 then
          v_op := v_op || jsonb_build_object('active',false,'auto_paused',true,'last_processed_at',now());
        end if;
        v_ops := jsonb_set(v_ops,array[v_key],v_op,true);
      end if;
    end if;
  end loop;

  v_pending := v_pending + greatest(0,coalesce((v_data->>'empirePendingUS')::bigint,0));
  v_data := jsonb_set(v_data,'{empireOperations}',v_ops,true);
  v_data := jsonb_set(v_data,'{empirePendingUS}',to_jsonb(v_pending),true);

  if p_action='empire_toggle' then
    v_item := coalesce(p_payload->>'id','');
    if not (v_business ? v_item) then raise exception 'Negocio no válido'; end if;
    v_level := coalesce((v_owned->>v_item)::integer,0);
    if v_level<1 then raise exception 'Primero debes adquirir este negocio'; end if;
    v_op := coalesce(v_ops->v_item,'{}'::jsonb);
    v_active := coalesce((v_op->>'active')::boolean,false);
    if v_active then
      v_op := v_op || jsonb_build_object('active',false,'auto_paused',false,'last_processed_at',now());
    else
      if v_energy<v_level*15 then raise exception 'No tienes energía suficiente para iniciar este negocio'; end if;
      v_op := v_op || jsonb_build_object('active',true,'auto_paused',false,'last_processed_at',now());
    end if;
    v_ops := jsonb_set(v_ops,array[v_item],v_op,true);
    v_data := jsonb_set(v_data,'{empireOperations}',v_ops,true);
  elsif p_action='empire_collect' then
    v_amount := v_pending;
    if v_amount>0 then
      v_balance := v_wallet.balance_us+v_amount;
      update public.wallets set balance_us=v_balance,updated_at=now() where player_id=p_player_id;
      insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
      values(p_player_id,'business_income',v_amount,v_balance,'Ingresos de negocios operados con energía',p_request_id,
        jsonb_build_object('source','empire_energy_operations'));
      v_data := jsonb_set(v_data,'{empirePendingUS}','0'::jsonb,true);
    else
      v_balance := v_wallet.balance_us;
    end if;
  else
    v_balance := v_wallet.balance_us;
  end if;

  update public.game_states
  set energy=v_energy,
      energy_updated_at=case
        when v_energy < coalesce(v_state.energy,100) then now()
        when v_energy_recovered>0 and v_energy<100 then v_state.energy_updated_at+make_interval(mins=>v_energy_recovered*5)
        when v_energy>=100 then now()
        else v_state.energy_updated_at
      end,
      state_data=v_data,
      updated_at=now()
  where player_id=p_player_id;

  return jsonb_build_object(
    'balance_us',coalesce(v_balance,v_wallet.balance_us),
    'energy',v_energy,
    'state_data',v_data,
    'amount',v_amount,
    'pending_us',coalesce((v_data->>'empirePendingUS')::bigint,0),
    'active',case when p_action='empire_toggle' then coalesce((v_ops->v_item->>'active')::boolean,false) else null end,
    'special_energy_per_hour',v_special_energy_per_hour
  );
end;
$function$;

create or replace function public.impetu_reset_special_energy_clock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if coalesce(old.state_data->'specialOwned','{}'::jsonb)
     is distinct from coalesce(new.state_data->'specialOwned','{}'::jsonb) then
    new.state_data := jsonb_set(
      coalesce(new.state_data,'{}'::jsonb),
      '{specialEnergyUpdatedAt}',
      to_jsonb(now()),
      true
    );
  end if;
  return new;
end;
$function$;

revoke all on function public.impetu_reset_special_energy_clock() from public, anon, authenticated;
drop trigger if exists trg_impetu_special_energy_clock on public.game_states;
create trigger trg_impetu_special_energy_clock
before update of state_data on public.game_states
for each row execute function public.impetu_reset_special_energy_clock();

revoke all on function public.impetu_empire_operation(uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.impetu_empire_operation(uuid,text,jsonb,text) to service_role;

