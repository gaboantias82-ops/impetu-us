-- ÍMPETU US — trusted game economy RPC (production-hardened definition).
-- This snapshot matches the currently deployed server logic; applying it is idempotent.
begin;
alter table public.game_states add column if not exists energy_updated_at timestamptz not null default now();
CREATE OR REPLACE FUNCTION public.impetu_game_action(p_player_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_wallet public.wallets%rowtype;
  v_state public.game_states%rowtype;
  v_data jsonb;
  v_balance bigint;
  v_amount bigint := 0;
  v_energy_cost integer := 0;
  v_reward bigint := 0;
  v_item text;
  v_level integer;
  v_cost bigint;
  v_income bigint := 0;
  v_elapsed bigint := 0;
  v_owned jsonb;
  v_missions jsonb;
  v_claimed boolean;
  v_entry_type text := 'purchase';
  v_description text;
  v_job text;
  v_recovered integer := 0;
  v_xp_reward integer := 0;
  v_today date;
  v_next_streak integer;
  v_history jsonb;
  v_record jsonb;
  v_badges jsonb;
  v_work_count integer := 0;
  v_market_catalog jsonb := '{"crown":{"title":"Corona del Fundador","category":"EMBLEMAS","icon":"♛","rarity":"LEGENDARIO","price":320},"crystal":{"title":"Cristal de Energía","category":"CRISTALES","icon":"◈","rarity":"ÉPICO","price":180},"emblem":{"title":"Emblema Ímpetu","category":"EMBLEMAS","icon":"⬡","rarity":"RARO","price":95},"token":{"title":"Ficha de Coleccionista","category":"COLECCIONABLES","icon":"✧","rarity":"COMÚN","price":45},"crown_silver":{"title":"Corona de Plata","category":"EMBLEMAS","icon":"♕","rarity":"POCO COMÚN","price":75},"crown_gold":{"title":"Corona Solar","category":"EMBLEMAS","icon":"♛","rarity":"MÍTICO","price":1250},"crest":{"title":"Escudo Imperial","category":"EMBLEMAS","icon":"⚜","rarity":"ÉPICO","price":260},"sigil":{"title":"Sello del Fundador","category":"EMBLEMAS","icon":"✥","rarity":"RARO","price":110},"banner":{"title":"Estandarte Ímpetu","category":"EMBLEMAS","icon":"⚑","rarity":"POCO COMÚN","price":80},"crest_unique":{"title":"Insignia Primera Era","category":"EMBLEMAS","icon":"✹","rarity":"ÚNICO","price":5000},"crystal_blue":{"title":"Cristal Boreal","category":"CRISTALES","icon":"💎","rarity":"RARO","price":140},"crystal_red":{"title":"Cristal Carmesí","category":"CRISTALES","icon":"♦","rarity":"ÉPICO","price":220},"crystal_violet":{"title":"Cristal Violeta","category":"CRISTALES","icon":"◆","rarity":"LEGENDARIO","price":480},"crystal_sun":{"title":"Núcleo Solar","category":"CRISTALES","icon":"☼","rarity":"MÍTICO","price":1400},"crystal_moon":{"title":"Fragmento Lunar","category":"CRISTALES","icon":"☾","rarity":"POCO COMÚN","price":70},"crystal_void":{"title":"Cristal del Vacío","category":"CRISTALES","icon":"✦","rarity":"ÚNICO","price":6500},"prism":{"title":"Prisma Ímpetu","category":"CRISTALES","icon":"◇","rarity":"COMÚN","price":40},"shard":{"title":"Fragmento Antiguo","category":"CRISTALES","icon":"⬖","rarity":"RARO","price":125},"chest_wood":{"title":"Cofre de Iniciado","category":"COFRES Y LLAVES","icon":"▣","rarity":"COMÚN","price":35},"chest_silver":{"title":"Cofre Argenta","category":"COFRES Y LLAVES","icon":"▣","rarity":"POCO COMÚN","price":85},"chest_gold":{"title":"Cofre Dorado","category":"COFRES Y LLAVES","icon":"▣","rarity":"ÉPICO","price":240},"chest_royal":{"title":"Cofre Real","category":"COFRES Y LLAVES","icon":"▣","rarity":"LEGENDARIO","price":550},"key_iron":{"title":"Llave de Hierro","category":"COFRES Y LLAVES","icon":"⚿","rarity":"COMÚN","price":25},"key_gold":{"title":"Llave Dorada","category":"COFRES Y LLAVES","icon":"⚿","rarity":"RARO","price":130},"key_ancient":{"title":"Llave Ancestral","category":"COFRES Y LLAVES","icon":"⚿","rarity":"MÍTICO","price":1100},"trophy_bronze":{"title":"Trofeo de Bronce","category":"TROFEOS","icon":"🏆","rarity":"POCO COMÚN","price":90},"trophy_silver":{"title":"Trofeo de Plata","category":"TROFEOS","icon":"🏆","rarity":"RARO","price":160},"trophy_gold":{"title":"Trofeo de Oro","category":"TROFEOS","icon":"🏆","rarity":"ÉPICO","price":300},"trophy_champion":{"title":"Copa del Campeón","category":"TROFEOS","icon":"♜","rarity":"LEGENDARIO","price":650},"medal_courage":{"title":"Medalla al Valor","category":"MEDALLAS","icon":"✪","rarity":"COMÚN","price":50},"medal_master":{"title":"Medalla Maestro","category":"MEDALLAS","icon":"✪","rarity":"ÉPICO","price":280},"medal_legend":{"title":"Medalla Leyenda","category":"MEDALLAS","icon":"✪","rarity":"MÍTICO","price":1350},"medal_unique":{"title":"Medalla Fundador Único","category":"MEDALLAS","icon":"✪","rarity":"ÚNICO","price":7200},"car_sport":{"title":"Deportivo Ímpetu","category":"VEHÍCULOS","icon":"🏎","rarity":"ÉPICO","price":420},"car_lux":{"title":"Sedán Imperial","category":"VEHÍCULOS","icon":"🚘","rarity":"LEGENDARIO","price":780},"bike":{"title":"Moto Vértigo","category":"VEHÍCULOS","icon":"🏍","rarity":"RARO","price":190},"hover":{"title":"Hovercar Neo","category":"VEHÍCULOS","icon":"✈","rarity":"MÍTICO","price":1600},"jet":{"title":"Jet Ejecutivo","category":"VEHÍCULOS","icon":"🛩","rarity":"ÚNICO","price":8500},"drone":{"title":"Dron Explorador","category":"VEHÍCULOS","icon":"🚁","rarity":"POCO COMÚN","price":95},"ring_silver":{"title":"Anillo Argenta","category":"JOYAS","icon":"💍","rarity":"POCO COMÚN","price":100},"ring_gold":{"title":"Anillo Solar","category":"JOYAS","icon":"💍","rarity":"ÉPICO","price":330},"necklace":{"title":"Collar de Zafiro","category":"JOYAS","icon":"📿","rarity":"RARO","price":210},"watch":{"title":"Reloj del Magnate","category":"JOYAS","icon":"⌚","rarity":"LEGENDARIO","price":690},"crown_jewel":{"title":"Joya de la Corona","category":"JOYAS","icon":"💠","rarity":"MÍTICO","price":1750},"bracelet":{"title":"Brazalete Ímpetu","category":"JOYAS","icon":"◉","rarity":"COMÚN","price":55},"orb":{"title":"Orbe de Poder","category":"ARTEFACTOS","icon":"🔮","rarity":"RARO","price":175},"totem":{"title":"Tótem del Imperio","category":"ARTEFACTOS","icon":"♜","rarity":"ÉPICO","price":360},"relic":{"title":"Reliquia Antigua","category":"ARTEFACTOS","icon":"⚱","rarity":"LEGENDARIO","price":720},"star":{"title":"Estrella Celestial","category":"ARTEFACTOS","icon":"🌟","rarity":"MÍTICO","price":1900},"artifact_one":{"title":"Artefacto de la Primera Era","category":"ARTEFACTOS","icon":"✺","rarity":"ÚNICO","price":9000},"compass":{"title":"Brújula del Explorador","category":"ARTEFACTOS","icon":"✥","rarity":"POCO COMÚN","price":115}}'::jsonb;
  v_market_item_id text;
  v_market_item jsonb;
  v_next_rarity text;
  v_evolved_id text;
  v_evolved_items jsonb;
  v_challenge_id uuid;
  v_session jsonb;
  v_started_at timestamptz;
  v_roll integer;
  v_rarity text;
  v_inventory jsonb;
  v_business jsonb := '{
    "foodcart":{"price":180,"income":8},"delivery":{"price":250,"income":10},
    "cafe":{"price":300,"income":15},"garage":{"price":450,"income":24},
    "studio":{"price":600,"income":32},"gym":{"price":800,"income":42},
    "fashion":{"price":1000,"income":55},"restaurant":{"price":1300,"income":70},
    "realty":{"price":1700,"income":90},"tech":{"price":2200,"income":115},
    "hotel":{"price":2800,"income":145},"tower":{"price":3500,"income":180}
  }'::jsonb;
  v_special jsonb := '{"sky":1800,"mall":1200,"airport":3000,"lab":2500}'::jsonb;
  v_mission_rewards jsonb := '{"first":80,"district":180,"innovation":250}'::jsonb;
begin
  if p_player_id is null or p_action is null then
    raise exception 'Solicitud de economía incompleta' using errcode = '22023';
  end if;

  insert into public.game_states(player_id) values (p_player_id)
  on conflict (player_id) do nothing;

  select * into v_wallet from public.wallets where player_id = p_player_id for update;
  if not found then raise exception 'No existe la billetera del jugador'; end if;
  select * into v_state from public.game_states where player_id = p_player_id for update;
  v_recovered := least(100-v_state.energy, greatest(0,floor(extract(epoch from (now()-v_state.energy_updated_at))/300)::integer));
  if v_recovered>0 then
    update public.game_states
      set energy=least(100,energy+v_recovered),
          energy_updated_at=case when energy+v_recovered>=100 then now() else energy_updated_at+make_interval(mins=>v_recovered*5) end
      where player_id=p_player_id;
    select * into v_state from public.game_states where player_id=p_player_id for update;
  end if;
  v_data := coalesce(v_state.state_data, '{}'::jsonb);
  v_balance := v_wallet.balance_us;

  if p_action = 'load' then
    return jsonb_build_object(
      'balance_us', v_balance,
      'energy', v_state.energy,
      'xp', v_state.xp,
      'streak', v_state.streak,
      'best_streak', v_state.best_streak,
      'best_score', v_state.best_score,
      'last_work_date', v_state.last_work_date,
      'daily_date', v_state.daily_date,
      'daily_done', v_state.daily_done,
      'state_data', v_data
    );
  end if;

  if p_action = 'save_progress' then
    -- Browser saves may contain cosmetic/local metadata only. Progression,
    -- streaks, scores, badges and task history are server-owned.
    v_data := v_data || (coalesce(p_payload, '{}'::jsonb) - array[
      'balance','balance_us','empireOwned','specialOwned','empireMissions',
      'expansionEventClaimed','empireLastClaim','marketInventory','marketRewards',
      'marketListings','marketHistory','marketEvolvedItems','marketStyle','workSession',
      'xp','streak','bestStreak','bestScore','dailyDate','dailyDone','lastWorkDate',
      'badges','completed','history','lastWorkTask','lastWorkAt'
    ]);
    update public.game_states
      set state_data = v_data,
          updated_at = now()
      where player_id = p_player_id;
    return jsonb_build_object('balance_us',v_balance,'energy',v_state.energy,'xp',v_state.xp,
      'streak',v_state.streak,'best_streak',v_state.best_streak,'state_data',v_data);
  end if;

  if p_request_id is not null and exists (
    select 1 from public.ledger_entries where idempotency_key = p_request_id
  ) then
    return jsonb_build_object('balance_us',v_balance,'energy',v_state.energy,'state_data',v_data,'duplicate',true,'market_item_id',(select metadata->>'market_item_id' from public.ledger_entries where idempotency_key=p_request_id));
  end if;

  v_item := coalesce(p_payload->>'id', p_payload->>'business_id', p_payload->>'mission_id','');

  if p_action = 'work_start' then
    v_job:=p_payload->>'job';
    if v_job='Trabajo básico' then v_energy_cost:=10;
    elsif v_job='Trabajo profesional' then v_energy_cost:=20;
    elsif v_job='Trabajo experto' then v_energy_cost:=30;
    else raise exception 'Tipo de trabajo no válido'; end if;
    if v_state.energy<v_energy_cost then raise exception 'No tienes energía suficiente'; end if;
    v_session:=v_data->'workSession';
    if v_session is not null and nullif(v_session->>'started_at','')::timestamptz>now()-interval '3 minutes' then
      raise exception 'Ya tienes una jornada activa';
    end if;
    v_challenge_id:=gen_random_uuid();
    v_data:=jsonb_set(v_data,'{workSession}',jsonb_build_object('id',v_challenge_id,'job',v_job,'started_at',now()),true);
  elsif p_action = 'work_cancel' then
    v_session:=v_data->'workSession';
    if v_session is not null and v_session->>'id'=p_payload->>'challenge_id' then
      v_data:=v_data-'workSession';
    end if;
  elsif p_action = 'work_complete' then
    v_job := p_payload->>'job';
    v_session:=v_data->'workSession';
    if v_session is null or v_session->>'id' is distinct from p_payload->>'challenge_id' or v_session->>'job' is distinct from v_job then
      raise exception 'La sesión de trabajo no es válida';
    end if;
    v_started_at:=nullif(v_session->>'started_at','')::timestamptz;
    if v_started_at is null or now()-v_started_at<interval '8 seconds' or now()-v_started_at>interval '3 minutes' then
      raise exception 'La jornada no cumple el tiempo mínimo o ha expirado';
    end if;
    v_data:=v_data-'workSession';
    if v_job = 'Trabajo básico' then v_energy_cost:=10; v_reward:=25;
    elsif v_job = 'Trabajo profesional' then v_energy_cost:=20; v_reward:=55;
    elsif v_job = 'Trabajo experto' then v_energy_cost:=30; v_reward:=90;
    else raise exception 'Tipo de trabajo no válido'; end if;
    if v_state.energy < v_energy_cost then raise exception 'No tienes energía suficiente'; end if;
    v_amount:=v_reward; v_entry_type:='work_reward'; v_description:='Recompensa por jornada: '||v_job;
    v_xp_reward := case v_job when 'Trabajo básico' then 20 when 'Trabajo profesional' then 35 when 'Trabajo experto' then 50 else 0 end;
    v_today := current_date;
    v_next_streak := case
      when v_state.last_work_date=v_today then greatest(1,coalesce(v_state.streak,1))
      when v_state.last_work_date=v_today-1 then greatest(0,coalesce(v_state.streak,0))+1
      else 1
    end;
    v_record := jsonb_build_object(
      'job',v_job,
      'task',left(coalesce(nullif(p_payload->>'task',''),'Jornada completada'),120),
      'reward',v_reward,
      'xp',v_xp_reward,
      'when',to_char(now() at time zone 'UTC','YYYY-MM-DD HH24:MI'),
      'completed_at',now()
    );
    v_history := case when jsonb_typeof(v_data->'history')='array' then v_data->'history' else '[]'::jsonb end;
    v_history := v_history || jsonb_build_array(v_record);
    if jsonb_array_length(v_history)>100 then v_history := v_history - 0; end if;
    v_badges := case when jsonb_typeof(v_data->'badges')='array' then v_data->'badges' else '[]'::jsonb end;
    if not (v_badges ? 'first') then v_badges := v_badges || jsonb_build_array('first'); end if;
    select count(*) into v_work_count from public.ledger_entries
      where player_id=p_player_id and entry_type='work_reward';
    if v_work_count>=4 and not (v_badges ? 'five') then v_badges := v_badges || jsonb_build_array('five'); end if;
    if v_next_streak>=3 and not (v_badges ? 'streak3') then v_badges := v_badges || jsonb_build_array('streak3'); end if;
    if v_next_streak>=7 and not (v_badges ? 'streak7') then v_badges := v_badges || jsonb_build_array('streak7'); end if;
    if v_job='Trabajo experto' and not (v_badges ? 'expert') then v_badges := v_badges || jsonb_build_array('expert'); end if;
    v_data := v_data || jsonb_build_object(
      'lastWorkAt',now(),
      'lastWorkTask',left(coalesce(nullif(p_payload->>'task',''),'Jornada completada'),120),
      'history',v_history,
      'badges',v_badges
    );
    update public.game_states
      set energy=energy-v_energy_cost,
          energy_updated_at=now(),
          xp=xp+v_xp_reward,
          streak=v_next_streak,
          best_streak=greatest(coalesce(best_streak,0),v_next_streak),
          last_work_date=v_today,
          state_data=v_data,
          updated_at=now()
      where player_id=p_player_id;
  elsif p_action in ('business_buy','business_upgrade') then
    if not (v_business ? v_item) then raise exception 'Negocio no válido'; end if;
    v_owned:=coalesce(v_data->'empireOwned','{}'::jsonb);
    v_level:=coalesce((v_owned->>v_item)::integer,0);
    if p_action='business_buy' then
      if v_level<>0 then raise exception 'Este negocio ya está adquirido'; end if;
      v_cost:=(v_business->v_item->>'price')::bigint; v_level:=1;
    else
      if v_level<1 or v_level>=5 then raise exception 'No se puede mejorar este negocio'; end if;
      v_cost:=round((v_business->v_item->>'price')::numeric*(0.55+v_level*0.3))::bigint; v_level:=v_level+1;
    end if;
    v_amount:=-v_cost; v_entry_type:='purchase'; v_description:='Inversión empresarial: '||v_item;
    v_data:=jsonb_set(v_data,'{empireOwned}',jsonb_set(v_owned,array[v_item],to_jsonb(v_level),true),true);
    if not (v_data ? 'empireLastClaim') then v_data:=jsonb_set(v_data,'{empireLastClaim}',to_jsonb(now()),true); end if;
  elsif p_action='special_buy' then
    if not (v_special ? v_item) then raise exception 'Construcción no válida'; end if;
    if coalesce((v_data->'specialOwned'->>v_item)::boolean,false) then raise exception 'Ya está construido'; end if;
    v_cost:=(v_special->>v_item)::bigint; v_amount:=-v_cost; v_entry_type:='purchase';
    v_description:='Megaproyecto: '||v_item;
    v_data:=jsonb_set(v_data,'{specialOwned}',jsonb_set(coalesce(v_data->'specialOwned','{}'::jsonb),array[v_item],'true'::jsonb,true),true);
  elsif p_action='mission_claim' then
    if not (v_mission_rewards ? v_item) then raise exception 'Misión no válida'; end if;
    v_owned:=coalesce(v_data->'empireOwned','{}'::jsonb);
    if v_item='first' and (select count(*) from jsonb_each_text(v_owned) where value::integer>0)<1 then raise exception 'Misión aún no completada'; end if;
    if v_item='district' and (select count(*) from jsonb_each_text(v_owned) where value::integer>0)<3 then raise exception 'Misión aún no completada'; end if;
    if v_item='innovation' and coalesce((v_owned->>'tech')::integer,0)<1 then raise exception 'Misión aún no completada'; end if;
    v_missions:=coalesce(v_data->'empireMissions','{}'::jsonb);
    if coalesce((v_missions->>v_item)::boolean,false) then raise exception 'Recompensa ya reclamada'; end if;
    v_reward:=(v_mission_rewards->>v_item)::bigint; v_amount:=v_reward; v_entry_type:='mission_reward';
    v_description:='Recompensa de misión: '||v_item;
    v_data:=jsonb_set(v_data,'{empireMissions}',jsonb_set(v_missions,array[v_item],'true'::jsonb,true),true);
  elsif p_action='event_claim' then
    v_owned:=coalesce(v_data->'empireOwned','{}'::jsonb);
    if (select count(*) from jsonb_each_text(v_owned) where value::integer>0)<2 then raise exception 'Evento aún no completado'; end if;
    if coalesce((v_data->>'expansionEventClaimed')::boolean,false) then raise exception 'Evento ya reclamado'; end if;
    v_amount:=120; v_entry_type:='event_reward'; v_description:='Recompensa de evento de expansión';
    v_data:=jsonb_set(v_data,'{expansionEventClaimed}','true'::jsonb,true);
  elsif p_action='market_buy' then
    if not (v_market_catalog ? v_item) then raise exception 'Artículo no válido'; end if;
    v_cost:=(v_market_catalog->v_item->>'price')::bigint;
    v_amount:=-v_cost; v_entry_type:='market_purchase'; v_description:='Compra de artículo: '||v_item;
    v_inventory:=coalesce(v_data->'marketInventory','{}'::jsonb);
    v_data:=jsonb_set(v_data,'{marketInventory}',jsonb_set(v_inventory,array[v_item],to_jsonb(coalesce((v_inventory->>v_item)::integer,0)+1),true),true);
  elsif p_action='market_chest_open' then
    if v_balance<120 then raise exception 'Saldo insuficiente para abrir el cofre'; end if;
    v_roll:=floor(random()*100)::integer;
    v_rarity:=case when v_roll<20 then 'COMÚN' when v_roll<40 then 'POCO COMÚN' when v_roll<60 then 'RARO' when v_roll<75 then 'ÉPICO' when v_roll<90 then 'LEGENDARIO' else 'MÍTICO' end;
    select key,value into v_market_item_id,v_market_item
      from jsonb_each(v_market_catalog)
      where value->>'rarity'=v_rarity
      order by random() limit 1;
    if v_market_item_id is null then raise exception 'No hay artículos disponibles para este cofre'; end if;
    v_amount:=-120; v_entry_type:='market_purchase'; v_description:='Cofre Ímpetu: '||v_market_item_id;
    v_inventory:=coalesce(v_data->'marketInventory','{}'::jsonb);
    v_data:=jsonb_set(v_data,'{marketInventory}',jsonb_set(v_inventory,array[v_market_item_id],to_jsonb(coalesce((v_inventory->>v_market_item_id)::integer,0)+1),true),true);
  elsif p_action='market_collection_claim' then
    v_inventory:=coalesce(v_data->'marketInventory','{}'::jsonb);
    if coalesce((v_data->'marketRewards'->>'founderSet')::boolean,false) then raise exception 'Colección ya reclamada'; end if;
    if coalesce((v_inventory->>'crown')::integer,0)<1 or coalesce((v_inventory->>'crystal')::integer,0)<1 or coalesce((v_inventory->>'trophy_gold')::integer,0)<1 then raise exception 'Colección aún no completada'; end if;
    v_amount:=150; v_entry_type:='event_reward'; v_description:='Recompensa de colección: Tríada de los Fundadores';
    v_data:=jsonb_set(v_data,'{marketRewards}',jsonb_set(coalesce(v_data->'marketRewards','{}'::jsonb),'{founderSet}','true'::jsonb,true),true);
  elsif p_action='market_style_buy' then
    v_cost:=case v_item when 'imperial' then 120 when 'neon' then 160 when 'celestial' then 220 else null end;
    if v_cost is null then raise exception 'Estilo no válido'; end if;
    if v_data->>'marketStyle'=v_item then raise exception 'Ese estilo ya está activo'; end if;
    v_amount:=-v_cost; v_entry_type:='market_purchase'; v_description:='Personalización de vitrina: '||v_item;
    v_data:=jsonb_set(v_data,'{marketStyle}',to_jsonb(v_item),true);
  elsif p_action='market_evolve' then
    v_market_item:=v_market_catalog->v_item;
    if v_market_item is null then
      v_evolved_items:=coalesce(v_data->'marketEvolvedItems','[]'::jsonb);
      select value into v_market_item from jsonb_array_elements(v_evolved_items) where value->>'id'=v_item limit 1;
    end if;
    if v_market_item is null then raise exception 'Artículo no válido para evolución'; end if;
    v_rarity:=v_market_item->>'rarity';
    v_next_rarity:=case v_rarity when 'COMÚN' then 'POCO COMÚN' when 'POCO COMÚN' then 'RARO' when 'RARO' then 'ÉPICO' when 'ÉPICO' then 'LEGENDARIO' when 'LEGENDARIO' then 'MÍTICO' when 'MÍTICO' then 'ÚNICO' else null end;
    if v_next_rarity is null then raise exception 'Este artículo no puede evolucionar más'; end if;
    v_inventory:=coalesce(v_data->'marketInventory','{}'::jsonb);
    if coalesce((v_inventory->>v_item)::integer,0)<3 then raise exception 'Necesitas tres unidades para evolucionar'; end if;
    v_evolved_id:='evolved-'||v_item||'-'||lower(replace(v_next_rarity,' ','-'));
    v_evolved_items:=coalesce(v_data->'marketEvolvedItems','[]'::jsonb);
    v_market_item:=jsonb_build_object('id',v_evolved_id,'name',coalesce(v_market_item->>'title',v_market_item->>'name')||' · '||v_next_rarity,'title',coalesce(v_market_item->>'title',v_market_item->>'name')||' · '||v_next_rarity,'category',v_market_item->>'category','icon',v_market_item->>'icon','rarity',v_next_rarity,'price',round((v_market_item->>'price')::numeric*2.2));
    v_inventory:=jsonb_set(v_inventory,array[v_item],to_jsonb((v_inventory->>v_item)::integer-3),true);
    v_inventory:=jsonb_set(v_inventory,array[v_evolved_id],to_jsonb(coalesce((v_inventory->>v_evolved_id)::integer,0)+1),true);
    if not exists(select 1 from jsonb_array_elements(v_evolved_items) e where e->>'id'=v_evolved_id) then v_evolved_items:=v_evolved_items||jsonb_build_array(v_market_item); end if;
    v_data:=jsonb_set(v_data,'{marketInventory}',v_inventory,true);
    v_data:=jsonb_set(v_data,'{marketEvolvedItems}',v_evolved_items,true);
    v_market_item_id:=v_evolved_id;
  elsif p_action='business_collect' then
    v_owned:=coalesce(v_data->'empireOwned','{}'::jsonb);
    select coalesce(sum((v_business->key->>'income')::bigint * value::bigint),0)
      into v_income from jsonb_each_text(v_owned) where value::integer>0 and v_business ? key;
    v_elapsed:=least(86400000,greatest(0,extract(epoch from (now()-coalesce((v_data->>'empireLastClaim')::timestamptz,now()))*1000)::bigint));
    v_amount:=floor(v_income*v_elapsed/3600000.0)::bigint;
    if v_amount<1 then raise exception 'Todavía no hay ingresos para cobrar'; end if;
    v_entry_type:='business_income'; v_description:='Ingresos de negocios acumulados';
    v_data:=jsonb_set(v_data,'{empireLastClaim}',to_jsonb(now()),true);
  else
    raise exception 'Acción de economía no permitida';
  end if;

  if v_amount<>0 then
    if v_balance+v_amount<0 then raise exception 'Saldo insuficiente'; end if;
    update public.wallets set balance_us=balance_us+v_amount, updated_at=now()
      where player_id=p_player_id returning balance_us into v_balance;
    insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
      values(p_player_id,v_entry_type,v_amount,v_balance,v_description,p_request_id,coalesce(p_payload,'{}'::jsonb)||jsonb_build_object('market_item_id',v_market_item_id));
  end if;

  update public.game_states set state_data=v_data, updated_at=now() where player_id=p_player_id;
  select * into v_state from public.game_states where player_id=p_player_id;
  return jsonb_build_object('balance_us',v_balance,'energy',v_state.energy,'xp',v_state.xp,'streak',v_state.streak,'best_streak',v_state.best_streak,'last_work_date',v_state.last_work_date,'state_data',v_state.state_data,'amount',v_amount,'market_item_id',v_market_item_id,'challenge_id',v_challenge_id);
end;
$function$;

revoke all on function public.impetu_game_action(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.impetu_game_action(uuid,text,jsonb,text) to service_role;
commit;
