-- Remove the redundant payout TXID unique index while preserving the canonical guard.
-- The canonical index is created by 20261211161254_treasury_payout_lifecycle.sql.
begin;

do $$
declare
  v_keep record;
  v_drop record;
begin
  select i.indisunique, pg_get_indexdef(i.indexrelid,1,true) as key_def,
         pg_get_expr(i.indpred,i.indrelid) as predicate
    into v_keep
  from pg_index i
  where i.indexrelid='public.cash_payout_transaction_hash_uidx'::regclass;

  select i.indisunique, pg_get_indexdef(i.indexrelid,1,true) as key_def,
         pg_get_expr(i.indpred,i.indrelid) as predicate
    into v_drop
  from pg_index i
  where i.indexrelid='public.cash_payout_tx_hash_unique'::regclass;

  if v_keep.indisunique is distinct from true
     or v_drop.indisunique is distinct from true
     or v_keep.key_def is distinct from v_drop.key_def
     or v_keep.predicate is distinct from v_drop.predicate
     or v_keep.key_def is distinct from 'lower(transaction_hash)'
     or v_keep.predicate is distinct from '(transaction_hash IS NOT NULL)' then
    raise exception 'Refusing to remove payout TXID index: indexes are not identical or canonical guard is missing';
  end if;
end
$$;

drop index public.cash_payout_tx_hash_unique;

commit;
