begin;
select cron.schedule(
  'impetu-market-auction-settlement',
  '* * * * *',
  'select public.impetu_market_auction_settle_due();'
);
commit;