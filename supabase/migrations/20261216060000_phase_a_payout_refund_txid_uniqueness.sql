create unique index if not exists cash_payout_unlock_refund_tx_uidx
on public.cash_payout_requests (lower(unlock_refund_tx_hash))
where unlock_refund_tx_hash is not null;