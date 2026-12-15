begin;

create or replace function public.impetu_market_auction_action(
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
  a public.market_auctions%rowtype;
  existing_bid public.market_auction_bids%rowtype;
  v_state public.game_states%rowtype;
  v_wallet public.wallets%rowtype;
  v_previous_wallet public.wallets%rowtype;
  v_item text;
  v_price bigint;
  v_duration integer;
  v_minimum bigint;
  v_delta bigint;
  v_inventory jsonb;
  v_data jsonb;
  v_balance bigint;
  v_auctions jsonb;
begin
  if p_player_id is null or p_action not in ('auction_feed','auction_list','auction_bid') then
    raise exception 'Acción de subasta no válida';
  end if;

  perform public.impetu_market_auction_settle_due();

  if p_action='auction_feed' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',q.id,'seller_id',q.seller_id,'seller_name',coalesce(p.display_name,p.username,'Jugador'),
      'item_id',q.item_id,'starting_price_us',q.starting_price_us,
      'current_bid_us',q.current_bid_us,'highest_bidder_id',q.highest_bidder_id,
      'ends_at',q.ends_at,'status',q.status,'created_at',q.created_at
    ) order by q.ends_at asc),'[]'::jsonb)
    into v_auctions
    from public.market_auctions q
    join public.players p on p.id=q.seller_id
    where q.status='active' and q.ends_at>now();
    return jsonb_build_object('auctions',v_auctions);
  end if;

  if p_request_id is null or length(p_request_id)<1 or length(p_request_id)>100 then
    raise exception 'Identificador de operación no válido';
  end if;

  if p_action='auction_list' then
    -- Idempotency lookup must happen before inventory validation: the first
    -- successful request already consumed the item from the seller's inventory.
    select * into a from public.market_auctions where request_id=p_request_id;
    if found then
      if a.seller_id<>p_player_id then
        raise exception 'Identificador de operación ya utilizado';
      end if;
      return jsonb_build_object('auction_id',a.id,'item_id',a.item_id,'status',a.status,'duplicate',true);
    end if;

    select * into v_state from public.game_states where player_id=p_player_id for update;
    if not found then raise exception 'No existe el estado del jugador'; end if;
    v_item:=coalesce(p_payload->>'item_id','');
    v_price:=coalesce((p_payload->>'starting_price_us')::bigint,0);
    v_duration:=coalesce((p_payload->>'duration_hours')::integer,24);
    if v_item='' or v_price<1 then raise exception 'Artículo o precio inicial no válido'; end if;
    if v_duration<1 or v_duration>72 then raise exception 'La duración debe ser de 1 a 72 horas'; end if;
    v_data:=coalesce(v_state.state_data,'{}'::jsonb);
    v_inventory:=coalesce(v_data->'marketInventory','{}'::jsonb);
    if coalesce((v_inventory->>v_item)::integer,0)<1 then raise exception 'No tienes una unidad disponible para subastar'; end if;
    v_inventory:=jsonb_set(v_inventory,array[v_item],to_jsonb((v_inventory->>v_item)::integer-1),true);
    v_data:=jsonb_set(v_data,'{marketInventory}',v_inventory,true);
    update public.game_states set state_data=v_data,updated_at=now() where player_id=p_player_id;
    insert into public.market_auctions(seller_id,item_id,starting_price_us,current_bid_us,ends_at,request_id)
    values(p_player_id,v_item,v_price,v_price,now()+make_interval(hours=>v_duration),p_request_id)
    returning * into a;
    return jsonb_build_object('auction_id',a.id,'item_id',a.item_id,'current_bid_us',a.current_bid_us,'ends_at',a.ends_at);
  end if;

  -- Resolve duplicate bids before checking whether the auction is still active.
  -- A retry after settlement must return the original result, never debit again.
  select * into existing_bid from public.market_auction_bids where request_id=p_request_id;
  if found then
    if existing_bid.bidder_id<>p_player_id then
      raise exception 'Identificador de operación ya utilizado';
    end if;
    select * into a from public.market_auctions where id=existing_bid.auction_id;
    return jsonb_build_object(
      'auction_id',a.id,'current_bid_us',a.current_bid_us,
      'ends_at',a.ends_at,'duplicate',true
    );
  end if;

  select * into a from public.market_auctions
    where id=(p_payload->>'auction_id')::uuid
    for update;
  if not found or a.status<>'active' or a.ends_at<=now() then
    raise exception 'La subasta ya terminó o no está disponible';
  end if;
  if a.seller_id=p_player_id then raise exception 'No puedes pujar por tu propia subasta'; end if;

  v_price:=coalesce((p_payload->>'amount_us')::bigint,0);
  v_minimum:=a.current_bid_us+greatest(1,ceil(a.current_bid_us*0.05)::bigint);
  if v_price<v_minimum then raise exception 'La puja mínima actual es % US',v_minimum; end if;

  select * into v_wallet from public.wallets where player_id=p_player_id for update;
  if not found then raise exception 'No existe tu billetera'; end if;
  v_delta:=v_price;
  if a.highest_bidder_id=p_player_id then v_delta:=v_price-a.current_bid_us; end if;
  if v_wallet.balance_us<v_delta then raise exception 'Saldo insuficiente para respaldar la puja'; end if;
  update public.wallets set balance_us=balance_us-v_delta,updated_at=now()
    where player_id=p_player_id returning balance_us into v_balance;
  insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
  values(p_player_id,'market_auction_bid',-v_delta,v_balance,'Reserva de puja en subasta ÍMPETU',p_request_id,
    jsonb_build_object('auction_id',a.id,'bid_us',v_price));

  if a.highest_bidder_id is not null and a.highest_bidder_id<>p_player_id then
    update public.wallets set balance_us=balance_us+a.current_bid_us,updated_at=now()
      where player_id=a.highest_bidder_id returning * into v_previous_wallet;
    insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
    values(a.highest_bidder_id,'market_auction_refund',a.current_bid_us,v_previous_wallet.balance_us,
      'Puja superada: fondos liberados','auction-refund:'||a.id::text||':'||a.current_bid_us::text,
      jsonb_build_object('auction_id',a.id,'new_bidder_id',p_player_id))
    on conflict (idempotency_key) do nothing;
  end if;

  update public.market_auctions
    set current_bid_us=v_price,highest_bidder_id=p_player_id,updated_at=now()
    where id=a.id;
  insert into public.market_auction_bids(auction_id,bidder_id,bid_amount_us,request_id)
    values(a.id,p_player_id,v_price,p_request_id);
  return jsonb_build_object('auction_id',a.id,'current_bid_us',v_price,'balance_us',v_balance,'ends_at',a.ends_at);
end;
$function$;

revoke all on function public.impetu_market_auction_action(uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.impetu_market_auction_action(uuid,text,jsonb,text) to service_role;

commit;