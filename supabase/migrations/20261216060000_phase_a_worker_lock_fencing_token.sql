alter table public.treasury_worker_locks
  add column if not exists lock_token uuid;

drop function if exists public.impetu_claim_auto_credit_worker(integer);
create function public.impetu_claim_auto_credit_worker(p_lease_seconds integer default 240)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_token uuid;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_lease_seconds < 30 or p_lease_seconds > 600 then
    raise exception 'Invalid lease duration';
  end if;
  update public.treasury_worker_locks
    set lock_token=gen_random_uuid(),
        locked_until=now() + make_interval(secs => p_lease_seconds),
        updated_at=now()
    where worker_name='auto_credit'
      and (locked_until is null or locked_until < now())
    returning lock_token into v_token;
  return v_token;
end;
$function$;

drop function if exists public.impetu_release_auto_credit_worker();
create function public.impetu_release_auto_credit_worker(p_lock_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  update public.treasury_worker_locks
    set locked_until=null, lock_token=null, updated_at=clock_timestamp()
    where worker_name='auto_credit'
      and lock_token=p_lock_token;
  return found;
end;
$function$;

revoke all on function public.impetu_claim_auto_credit_worker(integer) from public, anon, authenticated;
grant execute on function public.impetu_claim_auto_credit_worker(integer) to service_role;
revoke all on function public.impetu_release_auto_credit_worker(uuid) from public, anon, authenticated;
grant execute on function public.impetu_release_auto_credit_worker(uuid) to service_role;
