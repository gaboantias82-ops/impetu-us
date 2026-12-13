-- Remove the duplicate ledger lookup index; idx_ledger_player_date is retained.
begin;
drop index if exists public.ledger_entries_player_created_idx;
commit;