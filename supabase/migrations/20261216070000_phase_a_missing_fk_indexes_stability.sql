-- ÍMPETU US checkpoint 037.22
-- Cover foreign keys flagged by Supabase performance advisors.
create index if not exists market_auction_bids_bidder_id_idx
  on public.market_auction_bids (bidder_id);

create index if not exists market_auctions_highest_bidder_id_idx
  on public.market_auctions (highest_bidder_id);

create index if not exists telegram_publication_log_created_by_idx
  on public.telegram_publication_log (created_by);
