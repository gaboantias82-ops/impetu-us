-- ÍMPETU US — award the 500 US welcome credit only on first player creation.
-- Existing Telegram accounts keep their current balance and history.
begin;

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
  v_balance bigint;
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
  on conflict on constraint players_telegram_id_key do update
    set username = coalesce(nullif(trim(excluded.username),''), p.username),
        display_name = coalesce(nullif(trim(excluded.display_name),''), p.display_name),
        auth_user_id = coalesce(p.auth_user_id, excluded.auth_user_id)
  returning p.id, p.auth_user_id, (xmax = 0)
    into v_player_id, v_auth_user_id, v_is_new;

  insert into public.wallets(player_id, balance_us)
  values (v_player_id, 0)
  on conflict on constraint wallets_player_id_key do nothing;

  select w.balance_us into v_balance
  from public.wallets w
  where w.player_id = v_player_id
  for update;

  -- Existing accounts never receive a retroactive welcome credit.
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
    on conflict on constraint ledger_entries_idempotency_key_key do nothing;

    get diagnostics v_inserted = row_count;

    if v_inserted = 1 then
      update public.wallets
        set balance_us = balance_us + 500,
            updated_at = now()
      where public.wallets.player_id = v_player_id
      returning balance_us into v_balance;
    end if;
  end if;

  return query select v_player_id, v_auth_user_id, v_is_new, coalesce(v_balance,0)::numeric;
end;
$$;

revoke all on function public.register_telegram_player(bigint,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.register_telegram_player(bigint,text,text,uuid)
  to service_role;

commit;