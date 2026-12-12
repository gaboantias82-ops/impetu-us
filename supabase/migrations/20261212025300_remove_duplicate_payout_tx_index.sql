-- Remove the redundant payout TXID unique index while preserving the canonical guard.
-- The canonical index is created by 20261211161254_treasury_payout_lifecycle.sql.
begin;

do $$
declare
  v_keep text;
  v_drop text;
begin
  select pg_get_indexdef('public.cash_payout_transaction_hash_uidx'::regclass)
    into v_keep;
  select pg_get_indexdef('public.cash_payout_tx_hash_unique'::regclass)
    into v_drop;

  if v_keep is null or v_drop is null or v_keep <> v_drop then
    raise exception 'Refusing to remove payout TXID index: expected two identical indexes and canonical index is missing or differs';
  end if;
end
$$;

drop index public.cash_payout_tx_hash_unique;

commit;
