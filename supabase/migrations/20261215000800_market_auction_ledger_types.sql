begin;
alter table public.ledger_entries
  drop constraint if exists ledger_entries_entry_type_check;
alter table public.ledger_entries
  add constraint ledger_entries_entry_type_check
  check (entry_type = any (array[
    'welcome_bonus','welcome_credit','mission_reward','deposit','withdrawal',
    'purchase','admin_adjustment','work_reward','business_income','event_reward',
    'market_purchase','market_trade','referral_reward','withdrawal_hold',
    'withdrawal_release','withdrawal_paid','campaign_reward','migration_adjustment',
    'market_auction_bid','market_auction_refund','market_auction_sale'
  ]::text[]));
commit;