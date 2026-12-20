create or replace function public.impetu_create_energy_purchase_request(p_player_id uuid,p_tx_hash text)
returns jsonb language sql security invoker set search_path='' as $$ select private.impetu_create_energy_purchase_request(p_player_id,p_tx_hash); $$;
create or replace function public.impetu_review_energy_purchase(p_admin_user_id uuid,p_request_id uuid,p_approve boolean,p_confirmations integer default 0,p_verification_source text default null,p_verification_evidence jsonb default '{}'::jsonb,p_admin_note text default null)
returns jsonb language sql security invoker set search_path='' as $$ select private.impetu_review_energy_purchase(p_admin_user_id,p_request_id,p_approve,p_confirmations,p_verification_source,p_verification_evidence,p_admin_note); $$;
create or replace function public.impetu_claim_purchased_energy(p_player_id uuid)
returns jsonb language sql security invoker set search_path='' as $$ select private.impetu_claim_purchased_energy(p_player_id); $$;
revoke all on function public.impetu_create_energy_purchase_request(uuid,text) from public,anon,authenticated;
revoke all on function public.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.impetu_claim_purchased_energy(uuid) from public,anon,authenticated;
grant execute on function public.impetu_create_energy_purchase_request(uuid,text) to service_role;
grant execute on function public.impetu_review_energy_purchase(uuid,uuid,boolean,integer,text,jsonb,text) to service_role;
grant execute on function public.impetu_claim_purchased_energy(uuid) to service_role;