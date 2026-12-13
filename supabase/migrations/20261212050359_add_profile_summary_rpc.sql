-- Restore the profile summary RPC used by the current game client.
-- The staging schema already contains every referenced column and table.
begin;

create or replace function public.impetu_profile_summary(p_player_id uuid)
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $function$
  select jsonb_build_object(
    'balance_us', coalesce((select w.balance_us from public.wallets w where w.player_id=p_player_id),0),
    'energy', coalesce(s.energy,100),
    'xp', coalesce(s.xp,0),
    'streak', coalesce(s.streak,0),
    'best_streak', coalesce(s.best_streak,0),
    'best_score', coalesce(s.best_score,0),
    'last_work_date', s.last_work_date,
    'daily_done', coalesce(s.daily_done,false),
    'state_data', coalesce(s.state_data,'{}'::jsonb),
    'work_count', (select count(*) from public.ledger_entries l where l.player_id=p_player_id and l.entry_type='work_reward'),
    'mission_count', (select count(*) from public.ledger_entries l where l.player_id=p_player_id and l.entry_type in ('mission_reward','event_reward')),
    'expert_work_count', (select count(*) from public.ledger_entries l where l.player_id=p_player_id and l.entry_type='work_reward' and coalesce(l.description,'') ilike '%Trabajo experto%')
  )
  from (select 1) seed
  left join public.game_states s on s.player_id=p_player_id;
$function$;

revoke all on function public.impetu_profile_summary(uuid) from public, anon, authenticated;
grant execute on function public.impetu_profile_summary(uuid) to service_role;

commit;
