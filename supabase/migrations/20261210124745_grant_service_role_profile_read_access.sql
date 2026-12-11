-- Grant the server-only role read access needed by profile_summary.
-- No table privileges are granted to anon or authenticated.
grant select on table public.wallets, public.game_states, public.ledger_entries to service_role;
