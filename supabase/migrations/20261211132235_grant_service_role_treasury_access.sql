-- Grant only the server role the table access required by deposit-api.
-- anon/authenticated remain without direct access; RLS stays enabled.
grant select on table public.admin_users, public.deposit_requests, public.cash_payout_requests, public.cash_wallets to service_role;
grant insert on table public.deposit_requests to service_role;
