do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'impetu-market-auction-settlement'
  limit 1;

  if v_job_id is not null then
    perform cron.alter_job(job_id := v_job_id, active := false);
  end if;
end;
$$;
