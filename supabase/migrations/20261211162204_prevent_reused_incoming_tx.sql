-- Prevent one incoming blockchain transaction from being reused as both a deposit and a payout-unlock payment.
begin;

create table if not exists public.treasury_incoming_tx_claims (
  id uuid primary key default gen_random_uuid(),
  network text not null check (network in ('TRC20','BEP20')),
  tx_hash text not null,
  purpose text not null check (purpose in ('deposit','payout_unlock')),
  reference_id uuid not null,
  created_at timestamptz not null default now()
);
create unique index if not exists treasury_incoming_tx_claims_network_hash_uidx
  on public.treasury_incoming_tx_claims(network,lower(tx_hash));
alter table public.treasury_incoming_tx_claims enable row level security;
revoke all on public.treasury_incoming_tx_claims from anon,authenticated;
grant select,insert,update,delete on public.treasury_incoming_tx_claims to service_role;

insert into public.treasury_incoming_tx_claims(network,tx_hash,purpose,reference_id)
select network,lower(tx_hash),'deposit',id
from public.deposit_requests where status='approved'
on conflict(network,(lower(tx_hash))) do nothing;

insert into public.treasury_incoming_tx_claims(network,tx_hash,purpose,reference_id)
select network,lower(unlock_tx_hash),'payout_unlock',id
from public.cash_payout_requests where unlock_status='verified' and unlock_tx_hash is not null
on conflict(network,(lower(tx_hash))) do nothing;

create or replace function public.impetu_claim_incoming_treasury_tx()
returns trigger
language plpgsql security definer set search_path=public,pg_temp
as $function$
declare
  v_network text;
  v_hash text;
  v_purpose text;
  v_reference uuid;
begin
  if tg_table_name='deposit_requests' then
    if new.status<>'approved' or old.status='approved' then return new; end if;
    v_network:=new.network;
    v_hash:=lower(new.tx_hash);
    v_purpose:='deposit';
    v_reference:=new.id;
  elsif tg_table_name='cash_payout_requests' then
    if new.unlock_status<>'verified' or old.unlock_status='verified' then return new; end if;
    v_network:=new.network;
    v_hash:=lower(new.unlock_tx_hash);
    v_purpose:='payout_unlock';
    v_reference:=new.id;
  else
    return new;
  end if;
  insert into public.treasury_incoming_tx_claims(network,tx_hash,purpose,reference_id)
  values(v_network,v_hash,v_purpose,v_reference);
  return new;
exception when unique_violation then
  raise exception 'Este TXID ya fue utilizado en otra operación de tesorería';
end;
$function$;

drop trigger if exists claim_deposit_tx_on_approval on public.deposit_requests;
create trigger claim_deposit_tx_on_approval
after update of status on public.deposit_requests
for each row execute function public.impetu_claim_incoming_treasury_tx();

drop trigger if exists claim_payout_unlock_tx_on_verification on public.cash_payout_requests;
create trigger claim_payout_unlock_tx_on_verification
after update of unlock_status on public.cash_payout_requests
for each row execute function public.impetu_claim_incoming_treasury_tx();

revoke all on function public.impetu_claim_incoming_treasury_tx() from public,anon,authenticated;
grant execute on function public.impetu_claim_incoming_treasury_tx() to service_role;

commit;