-- ÍMPETU US · social systems: referrals, alliances, global ranking and player market
-- Additive and server-only. Does not create cash value or enable withdrawals.
begin;

alter table public.ledger_entries drop constraint if exists ledger_entries_entry_type_check;
alter table public.ledger_entries add constraint ledger_entries_entry_type_check
check (entry_type = any (array[
 'welcome_bonus','welcome_credit','mission_reward','deposit','withdrawal','purchase','admin_adjustment',
 'work_reward','business_income','event_reward','market_purchase','market_trade','referral_reward',
 'withdrawal_hold','withdrawal_release','withdrawal_paid','campaign_reward','migration_adjustment'
]::text[]));

create table if not exists public.player_referral_codes (
  player_id uuid primary key references public.players(id) on delete restrict,
  code text not null unique,
  created_at timestamptz not null default now()
);
insert into public.player_referral_codes(player_id,code)
select p.id, 'IMP' || upper(substr(replace(p.id::text,'-',''),1,10))
from public.players p on conflict (player_id) do nothing;

create table if not exists public.player_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_player_id uuid not null references public.players(id) on delete restrict,
  referred_player_id uuid not null unique references public.players(id) on delete restrict,
  referral_code text not null,
  status text not null default 'pending' check(status in ('pending','qualified','rejected')),
  attached_at timestamptz not null default now(),
  qualified_at timestamptz,
  check(referrer_player_id <> referred_player_id)
);
create index if not exists player_referrals_referrer_idx on public.player_referrals(referrer_player_id,status);

create table if not exists public.player_alliances (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  invite_code text not null unique,
  leader_player_id uuid not null references public.players(id) on delete restrict,
  description text not null default '',
  member_limit integer not null default 50 check(member_limit between 2 and 200),
  status text not null default 'active' check(status in ('active','paused','closed')),
  created_at timestamptz not null default now()
);
create table if not exists public.player_alliance_members (
  alliance_id uuid not null references public.player_alliances(id) on delete restrict,
  player_id uuid not null unique references public.players(id) on delete restrict,
  role text not null default 'member' check(role in ('leader','officer','member')),
  joined_at timestamptz not null default now(),
  primary key(alliance_id,player_id)
);
create index if not exists alliance_members_alliance_idx on public.player_alliance_members(alliance_id,joined_at);

create table if not exists public.player_market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_player_id uuid not null references public.players(id) on delete restrict,
  item_id text not null check(item_id ~ '^[a-z0-9_-]{2,80}$'),
  quantity integer not null default 1 check(quantity=1),
  price_us bigint not null check(price_us between 1 and 1000000000),
  status text not null default 'active' check(status in ('active','sold','cancelled')),
  buyer_player_id uuid references public.players(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sold_at timestamptz
);
create index if not exists player_market_active_idx on public.player_market_listings(status,created_at desc);
create index if not exists player_market_seller_idx on public.player_market_listings(seller_player_id,status);

create table if not exists public.player_market_fees (
  id integer primary key default 1 check(id=1),
  collected_us bigint not null default 0 check(collected_us>=0),
  updated_at timestamptz not null default now()
);
insert into public.player_market_fees(id) values(1) on conflict(id) do nothing;

create or replace function public.impetu_social_action(
  p_player_id uuid, p_action text, p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_code text; v_referrer uuid; v_alliance public.player_alliances%rowtype;
  v_listing public.player_market_listings%rowtype; v_state public.game_states%rowtype; v_inventory jsonb;
  v_item text; v_qty integer; v_price bigint; v_fee bigint; v_net bigint;
  v_balance bigint; v_seller_balance bigint; v_count integer; v_name text;
  v_slug text; v_invite text; v_rows jsonb;
begin
  if p_player_id is null then raise exception 'Cuenta de jugador no válida'; end if;
  insert into public.player_referral_codes(player_id,code)
  values(p_player_id,'IMP'||upper(substr(replace(p_player_id::text,'-',''),1,10)))
  on conflict(player_id) do nothing;

  if p_action='social_dashboard' then
    select code into v_code from public.player_referral_codes where player_id=p_player_id;
    select jsonb_build_object('id',a.id,'name',a.name,'slug',a.slug,'invite_code',a.invite_code,'role',m.role,
      'members',(select count(*) from public.player_alliance_members mm where mm.alliance_id=a.id))
      into v_rows from public.player_alliance_members m join public.player_alliances a on a.id=m.alliance_id
      where m.player_id=p_player_id and a.status='active' limit 1;
    return jsonb_build_object(
      'referral_code',v_code,
      'referral_count',(select count(*) from public.player_referrals where referrer_player_id=p_player_id),
      'qualified_referrals',(select count(*) from public.player_referrals where referrer_player_id=p_player_id and status='qualified'),
      'my_referral',(select jsonb_build_object('status',status,'attached_at',attached_at) from public.player_referrals where referred_player_id=p_player_id),
      'alliance',coalesce(v_rows,'null'::jsonb),
      'market_listings',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'seller_player_id',l.seller_player_id,'item_id',l.item_id,'quantity',l.quantity,'price_us',l.price_us,'created_at',l.created_at) order by l.created_at desc),'[]'::jsonb) from (select * from public.player_market_listings where status='active' and seller_player_id<>p_player_id order by created_at desc limit 60) l),
      'my_listings',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'item_id',item_id,'quantity',quantity,'price_us',price_us,'created_at',created_at) order by created_at desc),'[]'::jsonb) from public.player_market_listings where status='active' and seller_player_id=p_player_id)
    );
  elsif p_action='referral_attach' then
    v_code:=upper(trim(coalesce(p_payload->>'code','')));
    if length(v_code)<5 or length(v_code)>32 then raise exception 'Código de referido no válido'; end if;
    select player_id into v_referrer from public.player_referral_codes where code=v_code;
    if v_referrer is null then raise exception 'No encontramos ese código de referido'; end if;
    if v_referrer=p_player_id then raise exception 'No puedes usar tu propio código'; end if;
    insert into public.player_referrals(referrer_player_id,referred_player_id,referral_code)
      values(v_referrer,p_player_id,v_code) on conflict(referred_player_id) do nothing;
    if not found then raise exception 'Esta cuenta ya tiene un referido asignado'; end if;
    return jsonb_build_object('ok',true,'status','pending');
  elsif p_action='alliance_create' then
    if exists(select 1 from public.player_alliance_members where player_id=p_player_id) then raise exception 'Ya perteneces a una alianza'; end if;
    v_name:=trim(coalesce(p_payload->>'name',''));
    if length(v_name)<3 or length(v_name)>32 then raise exception 'El nombre debe tener entre 3 y 32 caracteres'; end if;
    v_slug:=lower(regexp_replace(v_name,'[^a-zA-Z0-9]+','-','g'))||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,6);
    v_invite:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
    insert into public.player_alliances(name,slug,invite_code,leader_player_id) values(v_name,v_slug,v_invite,p_player_id) returning * into v_alliance;
    insert into public.player_alliance_members(alliance_id,player_id,role) values(v_alliance.id,p_player_id,'leader');
    return jsonb_build_object('ok',true,'alliance_id',v_alliance.id,'name',v_alliance.name,'invite_code',v_alliance.invite_code);
  elsif p_action='alliance_join' then
    if exists(select 1 from public.player_alliance_members where player_id=p_player_id) then raise exception 'Ya perteneces a una alianza'; end if;
    v_invite:=upper(trim(coalesce(p_payload->>'invite_code','')));
    select * into v_alliance from public.player_alliances where invite_code=v_invite and status='active' for update;
    if not found then raise exception 'Código de alianza no válido'; end if;
    select count(*) into v_count from public.player_alliance_members where alliance_id=v_alliance.id;
    if v_count>=v_alliance.member_limit then raise exception 'La alianza alcanzó su límite de miembros'; end if;
    insert into public.player_alliance_members(alliance_id,player_id) values(v_alliance.id,p_player_id);
    return jsonb_build_object('ok',true,'alliance_id',v_alliance.id,'name',v_alliance.name);
  elsif p_action='alliance_leave' then
    delete from public.player_alliance_members where player_id=p_player_id and role<>'leader';
    if not found then raise exception 'El líder debe cerrar la alianza o transferir el liderazgo antes de salir'; end if;
    return jsonb_build_object('ok',true);
  elsif p_action='alliance_disband' then
    update public.player_alliances a set status='closed'
      where a.id=(select alliance_id from public.player_alliance_members where player_id=p_player_id and role='leader')
        and a.leader_player_id=p_player_id and a.status='active'
      returning a.* into v_alliance;
    if not found then raise exception 'Solo el líder puede cerrar su alianza'; end if;
    delete from public.player_alliance_members where alliance_id=v_alliance.id;
    return jsonb_build_object('ok',true);
  elsif p_action='market_list' then
    v_item:=coalesce(p_payload->>'item_id','');
    v_price:=nullif(p_payload->>'price_us','')::bigint;
    if v_price is null or v_price<1 or v_price>1000000000 then raise exception 'Precio no válido'; end if;
    select * into v_state from public.game_states where player_id=p_player_id for update;
    if not found then raise exception 'No se encontró tu inventario'; end if;
    v_inventory:=coalesce(v_state.state_data->'marketInventory','{}'::jsonb);
    v_qty:=coalesce((v_inventory->>v_item)::integer,0);
    if v_qty<1 then raise exception 'No tienes ese artículo disponible'; end if;
    v_inventory:=jsonb_set(v_inventory,array[v_item],to_jsonb(v_qty-1),true);
    update public.game_states set state_data=jsonb_set(state_data,'{marketInventory}',v_inventory,true),updated_at=now() where player_id=p_player_id;
    insert into public.player_market_listings(seller_player_id,item_id,price_us) values(p_player_id,v_item,v_price) returning * into v_listing;
    return jsonb_build_object('ok',true,'listing_id',v_listing.id);
  elsif p_action='market_cancel' then
    select * into v_listing from public.player_market_listings where id=(p_payload->>'listing_id')::uuid and seller_player_id=p_player_id and status='active' for update;
    if not found then raise exception 'Publicación no disponible'; end if;
    select * into v_state from public.game_states where player_id=p_player_id for update;
    if not found then raise exception 'No se encontró tu inventario'; end if;
    v_inventory:=coalesce(v_state.state_data->'marketInventory','{}'::jsonb);
    v_inventory:=jsonb_set(v_inventory,array[v_listing.item_id],to_jsonb(coalesce((v_inventory->>v_listing.item_id)::integer,0)+1),true);
    update public.game_states set state_data=jsonb_set(state_data,'{marketInventory}',v_inventory,true),updated_at=now() where player_id=p_player_id;
    update public.player_market_listings set status='cancelled',updated_at=now() where id=v_listing.id;
    return jsonb_build_object('ok',true);
  elsif p_action='market_buy_listing' then
    select * into v_listing from public.player_market_listings where id=(p_payload->>'listing_id')::uuid and status='active' for update;
    if not found then raise exception 'La publicación ya no está disponible'; end if;
    if v_listing.seller_player_id=p_player_id then raise exception 'No puedes comprar tu propia publicación'; end if;
    v_price:=v_listing.price_us; v_fee:=floor(v_price*0.05)::bigint; v_net:=v_price-v_fee;
    perform 1 from public.wallets where player_id in (p_player_id,v_listing.seller_player_id) order by player_id for update;
    select balance_us into v_balance from public.wallets where player_id=p_player_id;
    if v_balance is null or v_balance<v_price then raise exception 'Saldo insuficiente'; end if;
    select balance_us into v_seller_balance from public.wallets where player_id=v_listing.seller_player_id;
    if v_seller_balance is null then raise exception 'Billetera del vendedor no disponible'; end if;
    update public.wallets set balance_us=balance_us-v_price,updated_at=now() where player_id=p_player_id returning balance_us into v_balance;
    update public.wallets set balance_us=balance_us+v_net,updated_at=now() where player_id=v_listing.seller_player_id returning balance_us into v_seller_balance;
    select * into v_state from public.game_states where player_id=p_player_id for update;
    if not found then raise exception 'No se encontró tu inventario'; end if;
    v_inventory:=coalesce(v_state.state_data->'marketInventory','{}'::jsonb);
    v_inventory:=jsonb_set(v_inventory,array[v_listing.item_id],to_jsonb(coalesce((v_inventory->>v_listing.item_id)::integer,0)+1),true);
    update public.game_states set state_data=jsonb_set(state_data,'{marketInventory}',v_inventory,true),updated_at=now() where player_id=p_player_id;
    update public.player_market_listings set status='sold',buyer_player_id=p_player_id,sold_at=now(),updated_at=now() where id=v_listing.id;
    update public.player_market_fees set collected_us=collected_us+v_fee,updated_at=now() where id=1;
    insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
      values(p_player_id,'market_trade',-v_price,v_balance,'Compra a otro jugador', 'trade-buyer-'||v_listing.id, jsonb_build_object('listing_id',v_listing.id,'item_id',v_listing.item_id));
    insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
      values(v_listing.seller_player_id,'market_trade',v_net,v_seller_balance,'Venta a otro jugador (neto 95%)','trade-seller-'||v_listing.id,jsonb_build_object('listing_id',v_listing.id,'item_id',v_listing.item_id,'fee_us',v_fee));
    return jsonb_build_object('ok',true,'item_id',v_listing.item_id,'price_us',v_price,'fee_us',v_fee,'seller_received_us',v_net);
  elsif p_action='leaderboard' then
    select coalesce(jsonb_agg(row_data order by rank),'[]'::jsonb) into v_rows from (
      select jsonb_build_object('rank',row_number() over(order by coalesce(gs.xp,0) desc,w.balance_us desc,p.created_at asc),'player_name',coalesce(nullif(p.display_name,''),nullif(p.username,''),'Jugador'),'xp',coalesce(gs.xp,0),'level',floor(coalesce(gs.xp,0)/100)+1,'score',coalesce(gs.best_score,0),'alliance',a.name) as row_data,
      row_number() over(order by coalesce(gs.xp,0) desc,w.balance_us desc,p.created_at asc) as rank
      from public.players p join public.wallets w on w.player_id=p.id left join public.game_states gs on gs.player_id=p.id
      left join public.player_alliance_members am on am.player_id=p.id left join public.player_alliances a on a.id=am.alliance_id
      where p.status='active' order by coalesce(gs.xp,0) desc,w.balance_us desc,p.created_at asc limit 100
    ) q;
    return jsonb_build_object('rows',v_rows);
  else
    raise exception 'Acción social no permitida';
  end if;
end; $$;

create or replace function public.impetu_qualify_referral()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_ref public.player_referrals%rowtype; v_ref_balance bigint; v_player_balance bigint;
begin
  if new.amount_us<=0 or new.entry_type not in ('work_reward','business_income','mission_reward','event_reward') then return new; end if;
  select * into v_ref from public.player_referrals where referred_player_id=new.player_id and status='pending' for update;
  if not found then return new; end if;
  update public.player_referrals set status='qualified',qualified_at=now() where id=v_ref.id;
  update public.wallets set balance_us=balance_us+100,updated_at=now() where player_id=v_ref.referrer_player_id returning balance_us into v_ref_balance;
  if v_ref_balance is null then raise exception 'No se encontró la billetera del referente'; end if;
  update public.wallets set balance_us=balance_us+100,updated_at=now() where player_id=v_ref.referred_player_id returning balance_us into v_player_balance;
  if v_player_balance is null then raise exception 'No se encontró la billetera del jugador referido'; end if;
  insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
  values(v_ref.referrer_player_id,'referral_reward',100,v_ref_balance,'Bono por referido cualificado','referral-referrer-'||v_ref.id,jsonb_build_object('referral_id',v_ref.id));
  insert into public.ledger_entries(player_id,entry_type,amount_us,balance_after,description,idempotency_key,metadata)
  values(v_ref.referred_player_id,'referral_reward',100,v_player_balance,'Bono de bienvenida por referido cualificado','referral-player-'||v_ref.id,jsonb_build_object('referral_id',v_ref.id));
  return new;
end; $$;
drop trigger if exists player_referral_qualify_after_earn on public.ledger_entries;
create trigger player_referral_qualify_after_earn after insert on public.ledger_entries
for each row execute function public.impetu_qualify_referral();

alter table public.player_referral_codes enable row level security;
alter table public.player_referrals enable row level security;
alter table public.player_alliances enable row level security;
alter table public.player_alliance_members enable row level security;
alter table public.player_market_listings enable row level security;
alter table public.player_market_fees enable row level security;
revoke all on public.player_referral_codes,public.player_referrals,public.player_alliances,
 public.player_alliance_members,public.player_market_listings,public.player_market_fees from anon,authenticated;
revoke all on function public.impetu_social_action(uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.impetu_qualify_referral() from public,anon,authenticated;
grant execute on function public.impetu_social_action(uuid,text,jsonb) to service_role;

commit;
