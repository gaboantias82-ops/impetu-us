-- ÍMPETU US staging: BEP20 is the only permitted network at the payout table boundary.
-- Existing rows were checked before validation; historical data is never deleted or rewritten.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.cash_payout_requests'::regclass
      AND conname = 'cash_payout_requests_network_bep20_check'
  ) THEN
    ALTER TABLE public.cash_payout_requests
      ADD CONSTRAINT cash_payout_requests_network_bep20_check
      CHECK (network = 'BEP20') NOT VALID;
  END IF;
END $$;

ALTER TABLE public.cash_payout_requests
  VALIDATE CONSTRAINT cash_payout_requests_network_bep20_check;
