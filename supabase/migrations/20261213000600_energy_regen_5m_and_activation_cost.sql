-- ÍMPETU US: regenerate 1 energy every 5 minutes and charge 15 per level on activation.
-- Preserve chronological processing so future regeneration cannot fund earlier hours.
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
  v_energy_cursor timestamptz;
  v_next_event timestamptz;
  v_due_at timestamptz;
  v_due_key text;
  v_due_op jsonb;
  v_due_level integer;
  v_ticks integer;
  v_pending bigint := 0;
  v_amount bigint := 0;
  v_balance bigint;
  v_last timestamptz;
  v_active boolean;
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

  v_energy := greatest(0,least(100,coalesce(v_state.energy,100)));
  v_energy_cursor := coalesce(v_state.energy_updated_at,now());
  v_data := coalesce(v_state.state_data,'{}'::jsonb);
  v_owned := coalesce(v_data->'empireOwned','{}'::jsonb);
  v_ops := coalesce(v_data->'empireOperations','{}'::jsonb);

  -- Bound catch-up work to 24 hours per operation, preserving the latest window.
  for v_key,v_op in select key,value from jsonb_each(v_ops) order by key loop
    if coalesce((v_op->>'active')::boolean,false) then
      v_last := coalesce(nullif(v_op->>'last_processed_at','')::timestamptz,now());
      if v_last < now()-interval '24 hours' then
        v_ops := jsonb_set(v_ops,array[v_key],v_op||jsonb_build_object('last_processed_at',now()-interval '24 hours'),true);
      end if;
    end if;
  end loop;

  -- Walk each due hourly boundary. Regeneration is applied only up to that
  -- boundary, before charging the businesses due at that same boundary.
  loop
    select min(coalesce(nullif(value->>'last_processed_at','')::timestamptz,now()) + interval '1 hour')
      into v_next_event
    from jsonb_each(v_ops)
    where coalesce((value->>'active')::boolean,false)
      and coalesce(nullif(value->>'last_processed_at','')::timestamptz,now()) + interval '1 hour' <= now();

    exit when v_next_event is null;

    if v_next_event > v_energy_cursor then
      if v_energy >= 100 then
        v_energy_cursor := v_next_event;
      else
        v_ticks := greatest(0,floor(extract(epoch from (v_next_event-v_energy_cursor))/300)::integer);
        v_energy_recovered := least(100-v_energy,v_ticks);
        v_energy := v_energy + v_energy_recovered;
        v_energy_cursor := v_energy_cursor + make_interval(mins=>v_ticks*5);
      end if;
    end if;

    for v_due_key,v_due_op in
      select key,value from jsonb_each(v_ops)
      where coalesce((value->>'active')::boolean,false)
        and coalesce(nullif(value->>'last_processed_at','')::timestamptz,now()) + interval '1 hour' <= v_next_event
      order by key
    loop
      v_due_level := coalesce((v_owned->>v_due_key)::integer,0);
      if v_due_level<1 or not (v_business ? v_due_key) then
        v_due_op := v_due_op || jsonb_build_object('active',false,'auto_paused',true,'last_processed_at',v_next_event);
      elsif v_energy >= v_due_level*15 then
        v_energy := v_energy-(v_due_level*15);
        v_pending := v_pending + ((v_business->v_due_key->>'income')::bigint*v_due_level);
        v_due_op := v_due_op || jsonb_build_object('last_processed_at',v_next_event,'auto_paused',false);
      else
        v_due_op := v_due_op || jsonb_build_object('active',false,'auto_paused',true,'last_processed_at',v_next_event);
      end if;
      v_ops := jsonb_set(v_ops,array[v_due_key],v_due_op,true);
    end loop;
  end loop;

  -- Bring passive regeneration forward to the current time after all due work.
  if now() > v_energy_cursor then
    if v_energy >= 100 then
      v_energy_cursor := now();
    else
      v_ticks := greatest(0,floor(extract(epoch from (now()-v_energy_cursor))/300)::integer);
      v_energy_recovered := least(100-v_energy,v_ticks);
      v_energy := v_energy + v_energy_recovered;
      v_energy_cursor := v_energy_cursor + make_interval(mins=>v_ticks*5);
      if v_energy >= 100 then v_energy_cursor := now(); end if;
    end if;
  end if;

  -- Sanitize invalid active operations and ensure no out-of-range energy is stored.
  for v_key,v_op in select key,value from jsonb_each(v_ops) order by key loop
    if coalesce((v_op->>'active')::boolean,false)
       and (coalesce((v_owned->>v_key)::integer,0)<1 or not (v_business ? v_key)) then
      v_ops := jsonb_set(v_ops,array[v_key],v_op||jsonb_build_object('active',false,'auto_paused',true),true);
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
      -- Charge the activation cost immediately: 15 energy per owned level.
      v_energy := v_energy-(v_level*15);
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
  set energy=greatest(0,least(100,v_energy)),
      energy_updated_at=case when v_energy>=100 then now() else v_energy_cursor end,
      state_data=v_data,
      updated_at=now()
  where player_id=p_player_id;

  return jsonb_build_object(
    'balance_us',coalesce(v_balance,v_wallet.balance_us),
    'energy',greatest(0,least(100,v_energy)),
    'state_data',v_data,
    'amount',v_amount,
    'pending_us',coalesce((v_data->>'empirePendingUS')::bigint,0),
    'active',case when p_action='empire_toggle' then coalesce((v_ops->v_item->>'active')::boolean,false) else null end
  );
end;
$function$;

revoke all on function public.impetu_empire_operation(uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.impetu_empire_operation(uuid,text,jsonb,text) to service_role;
