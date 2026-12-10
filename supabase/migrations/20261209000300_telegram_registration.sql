-- ÍMPETU US — secure Telegram registration and one-time welcome credit
-- Additive migration for the currently deployed legacy-shaped public tables.
-- Does not delete or rewrite existing player, wallet, deposit or withdrawal rows.

begin;

do $$
declare
  v_missing text;
begin
  select string_agg(required.column_name, ', ')
    into v_missing
  from (values
    ('players','id','uuid'),
    ('players','telegram_id','bigint'),
    ('players','username','text'),
    ('players','display_name','text'),
    ('wallets','player_id','uuid'),
    ('wallets','balance_us','numeric'),
    ('ledger_entries','player_id','uuid'),
    ('ledger_entries','amount_us','bigint'),
    ('ledger_entries','entry_type','text'),
    ('ledger_entries','idempotency_key','text')
  ) as required(table_name,column_name,expected_type)
  left join information_schema.columns c
    on c.table_schema='public'
   and c.table_name=required.table_name
   and c.column_name=required.column_name
  where c.column_name is null
     or (required.expected_type='uuid' and c.data_type <> 'uuid')
     or (required.expected_type='text' and c.data_type not in ('text','character varying'))
     or (required.expected_type='numeric' and c.data_type not in ('numeric','bigint','integer','double precision','real'))
     or (required.expected_type='bigint' and c.data_type <> 'bigint');

  if v_missing is not null then
    raise exception 'ÍMPETU registration migration stopped: missing or incompatible columns: %', v_missing;
  end if;
end $$;

alter table public.players
  add column if not exists auth_user_id uuid;

alter table public.ledger_entries
  add column if not exists metadata jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.players'::regclass
      and conname='players_auth_user_id_fkey'
  ) then
    alter table public.players
      add constraint players_auth_user_id_fkey
      foreign key (auth_user_id) references auth.users(id) on delete restrict;
  end if;
end $$;

create unique index if not exists players_telegram_id_uidx
  on public.players(telegram_id);

create unique index if not exists players_auth_user_id_uidx
  on public.players(auth_user_id)
  where auth_user_id is not null;

create unique index if not exists wallets_player_id_uidx
  on public.wallets(player_id);

create unique index if not exists ledger_entries_idempotency_key_uidx
  on public.ledger_entries(idempotency_key);

create or replace function public.register_telegram_player(
  p_telegram_id bigint,
  p_username text,
  p_display_name text,
  p_auth_user_id uuid
)
returns table (
  player_id uuid,
  auth_user_id uuid,
  is_new_player boolean,
  balance_us numeric
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player_id uuid;
  v_auth_user_id uuid;
  v_is_new boolean;
  v_inserted integer;
  v_balance numeric;
begin
  if p_telegram_id is null or p_telegram_id <= 0 or p_auth_user_id is null then
    raise exception 'Telegram identity and Supabase auth identity are required';
  end if;

  insert into public.players as p (
    id, telegram_id, username, display_name, auth_user_id
  )
  values (
    gen_random_uuid(),
    p_telegram_id,
    nullif(trim(coalesce(p_username,'')),''),
    coalesce(nullif(trim(coalesce(p_display_name,'')),''),'Jugador'),
    p_auth_user_id
  )
  on conflict (telegram_id) do update
    set username = coalesce(nullif(trim(excluded.username),''), p.username),
        display_name = coalesce(nullif(trim(excluded.display_name),''), p.display_name),
        auth_user_id = coalesce(p.auth_user_id, excluded.auth_user_id)
  returning p.id, p.auth_user_id, (xmax = 0)
    into v_player_id, v_auth_user_id, v_is_new;

  insert into public.wallets(player_id, balance_us)
  values (v_player_id, 0)
  on conflict (player_id) do nothing;

  select w.balance_us into v_balance
  from public.wallets w
  where w.player_id = v_player_id
  for update;

  -- Only accounts created by this registration receive the one-time 500 US welcome bonus.
  if v_is_new then
    insert into public.ledger_entries(
      player_id, amount_us, entry_type, balance_after, idempotency_key, metadata
    )
    values (
      v_player_id,
      500,
      'welcome_bonus',
      coalesce(v_balance,0) + 500,
      'welcome:telegram:' || p_telegram_id,
      jsonb_build_object('source','telegram_registration','currency','US','policy_version',1)
    )
    on conflict (idempotency_key) do nothing;

    get diagnostics v_inserted = row_count;

    if v_inserted = 1 then
      update public.wallets
        set balance_us = balance_us + 500,
            updated_at = now()
      where public.wallets.player_id = v_player_id
      returning balance_us into v_balance;
    end if;
  end if;

  return query select v_player_id, v_auth_user_id, v_is_new, coalesce(v_balance,0);
end;
$$;

alter table public.players enable row level security;
alter table public.wallets enable row level security;
alter table public.ledger_entries enable row level security;

revoke all on public.players, public.wallets, public.ledger_entries
  from anon, authenticated;

revoke all on function public.register_telegram_player(bigint,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.register_telegram_player(bigint,text,text,uuid)
  to service_role;

commit;
