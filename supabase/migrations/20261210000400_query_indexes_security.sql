-- ÍMPETU US — query indexes and server-only RPC permissions
begin;
drop index if exists public.players_telegram_id_uidx;
drop index if exists public.wallets_player_id_uidx;
drop index if exists public.ledger_entries_idempotency_key_uidx;

create index if not exists admin_audit_logs_actor_idx on public.admin_audit_logs(actor_user_id);
create index if not exists cash_payout_requests_player_idx on public.cash_payout_requests(player_id,created_at desc);
create index if not exists cash_payout_requests_reviewer_idx on public.cash_payout_requests(reviewed_by) where reviewed_by is not null;
create index if not exists deposit_requests_player_idx on public.deposit_requests(player_id,created_at desc);
create index if not exists deposit_requests_reviewer_idx on public.deposit_requests(reviewed_by) where reviewed_by is not null;
create index if not exists deposit_requests_ledger_idx on public.deposit_requests(credited_ledger_entry_id) where credited_ledger_entry_id is not null;
create index if not exists legacy_snapshots_reviewer_idx on public.legacy_snapshots(reviewed_by) where reviewed_by is not null;
create index if not exists player_alliances_leader_idx on public.player_alliances(leader_player_id);
create index if not exists player_market_buyer_idx on public.player_market_listings(buyer_player_id) where buyer_player_id is not null;
create index if not exists player_missions_mission_idx on public.player_missions(mission_id);
create index if not exists sponsor_campaigns_provider_idx on public.sponsor_campaigns(provider_id) where provider_id is not null;
create index if not exists sponsor_conversions_campaign_idx on public.sponsor_conversions(campaign_id) where campaign_id is not null;
create index if not exists withdrawal_requests_player_idx on public.withdrawal_requests(player_id,created_at desc);
create index if not exists withdrawal_requests_reviewer_idx on public.withdrawal_requests(reviewed_by) where reviewed_by is not null;

revoke all on function public.impetu_game_action(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.impetu_game_action(uuid,text,jsonb,text) to service_role;
revoke all on function public.impetu_social_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.impetu_social_action(uuid,text,jsonb) to service_role;
revoke all on function public.register_telegram_player(bigint,text,text,uuid) from public,anon,authenticated;
grant execute on function public.register_telegram_player(bigint,text,text,uuid) to service_role;

drop policy if exists game_states_select_self on public.game_states;
drop policy if exists player_missions_select_self on public.player_missions;
drop policy if exists admin_users_select_self on public.admin_users;
commit;