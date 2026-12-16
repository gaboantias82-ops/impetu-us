import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyIncomingUsdt } from "./blockchain.ts";
const cors = { "Access-Control-Allow-Origin": "null", "Access-Control-Allow-Headers": "content-type,x-impetu-worker-secret", "Access-Control-Allow-Methods": "POST,OPTIONS" };
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type":"application/json", "Cache-Control":"no-store" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return reply({error:"Method not allowed"},405);
  try {
    const secret=req.headers.get("x-impetu-worker-secret") || "";
    if (secret.length < 64) return reply({error:"Unauthorized"},401);
    const url=Deno.env.get("SUPABASE_URL"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return reply({error:"Worker configuration unavailable"},500);
    const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:authorized,error:authError}=await db.rpc("impetu_authorize_auto_credit_worker",{p_secret:secret});
    if (authError || authorized !== true) return reply({error:"Unauthorized"},401);
    const {data:claimed,error:claimError}=await db.rpc("impetu_claim_auto_credit_worker",{p_lease_seconds:240});
    if (claimError) return reply({error:"Worker lock unavailable"},503);
    const lockToken = typeof claimed === "string" ? claimed : null;
    if (!lockToken) return reply({ok:true,skipped:"another worker holds the lease"});
    let processed=0,credited=0,unverified=0,errors=0;
    try {
      const {data:cfg,error:cfgError}=await db.from("treasury_config").select("deposit_intake_enabled,auto_credit_enabled,bep20_address,min_bep20_confirmations").eq("id",true).single();
      if (cfgError || !cfg) throw new Error("Treasury configuration unavailable");
      if (!cfg.deposit_intake_enabled || !cfg.auto_credit_enabled) return reply({ok:true,skipped:"automatic credit or deposit intake is disabled",processed,credited,unverified,errors});
      const {data:admins,error:adminError}=await db.from("admin_users").select("user_id").eq("is_active",true).in("role",["super_admin","admin","finance"]).limit(1);
      if (adminError || !admins?.length) throw new Error("No active treasury administrator is configured");
      const adminId=admins[0].user_id;
      const {data:queue,error:queueError}=await db.from("deposit_requests").select("id,player_id,network,amount_usdt,tx_hash,status").eq("status","pending").eq("network","BEP20").order("created_at",{ascending:true}).limit(10);
      if (queueError) throw new Error("Could not read pending deposit queue");
      for (const deposit of queue || []) {
        processed++;
        const network="BEP20" as const;
        if (deposit.network !== "BEP20" || !deposit.tx_hash || !deposit.amount_usdt) { errors++; continue; }
        const recipient=cfg.bep20_address;
        const minConfirmations=cfg.min_bep20_confirmations;
        const evidence=await verifyIncomingUsdt({network,txHash:deposit.tx_hash,recipient,amount:String(deposit.amount_usdt),minConfirmations});
        console.log("deposit_verification_result",{depositId:deposit.id,network,verified:evidence.verified,reason:evidence.verified?null:evidence.reason});
        if (!evidence.verified) { unverified++; continue; }
        const {data:creditResult,error:creditError}=await db.rpc("impetu_review_deposit",{p_admin_user_id:adminId,p_deposit_id:deposit.id,p_approve:true,p_confirmations:evidence.confirmations,p_verification_source:evidence.verificationSource,p_verification_evidence:evidence,p_admin_note:"Acreditación automática: verificación blockchain satisfactoria. 1 USDT = 1.000 US."});
        if (creditError) {
          console.error("deposit_credit_rpc_error",{depositId:deposit.id,code:creditError.code,message:creditError.message,details:creditError.details,hint:creditError.hint});
          errors++;
          continue;
        }
        console.log("deposit_credit_rpc_success",{depositId:deposit.id,result:creditResult});
        credited++;
      }
      return reply({ok:true,processed,credited,unverified,errors});
    } finally {
      const {error: releaseError} = await db.rpc("impetu_release_auto_credit_worker",{p_lock_token:lockToken});
      if (releaseError) console.error("worker_lock_release_error",{message:releaseError.message});
    }
  } catch (error) {
    console.error("auto-credit-worker",error);
    return reply({error:"Automatic credit worker failed safely"},500);
  }
});