import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyIncomingUsdt } from "./blockchain.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const isUuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const normalizeTx=(v:unknown)=>{if(typeof v!=="string")return null;const h=v.trim().replace(/^0x/i,"").toLowerCase();return /^[0-9a-f]{64}$/.test(h)?"0x"+h:null;};
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Método no permitido."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!service)return reply({error:"Configuración del servidor incompleta."},500);
  const bearer=req.headers.get("Authorization")||"",token=bearer.startsWith("Bearer ")?bearer.slice(7):"";
  if(!token)return reply({error:"Sesión no válida."},401);
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:auth,error:authError}=await userClient.auth.getUser(token);
  if(authError||!auth.user)return reply({error:"La sesión expiró. Abre nuevamente ÍMPETU US desde Telegram."},401);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const body=await req.json();if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Solicitud no válida."},400);
  const action=typeof body.action==="string"?body.action:"";
  const adminActions=["energy_purchase_admin_queue","energy_purchase_admin_review","energy_purchase_admin_set_intake"];
  if(adminActions.includes(action)){
   const {data:admin,error:adminError}=await db.from("admin_users").select("role,is_active").eq("user_id",auth.user.id).maybeSingle();
   if(adminError||!admin?.is_active||!["super_admin","admin","finance"].includes(admin.role))return reply({error:"Solo tesorería autorizada puede revisar compras de energía."},403);
   if(action==="energy_purchase_admin_set_intake"){
    if(typeof body.enabled!=="boolean")return reply({error:"Estado de recepción no válido."},400);
    const {data:cfg,error:cfgError}=await db.from("treasury_config").update({energy_purchase_intake_enabled:body.enabled,updated_at:new Date().toISOString()}).eq("id",true).select("energy_purchase_intake_enabled,bep20_address,min_bep20_confirmations").single();
    if(cfgError||!cfg)return reply({error:"No se pudo actualizar la recepción de energía."},500);
    await db.from("admin_audit_logs").insert({actor_user_id:auth.user.id,action:body.enabled?"energy_purchase_intake_enabled":"energy_purchase_intake_disabled",target_type:"treasury_config",details:{enabled:body.enabled}});
    return reply({ok:true,enabled:cfg.energy_purchase_intake_enabled,address:cfg.bep20_address,minConfirmations:cfg.min_bep20_confirmations});
   }
   if(action==="energy_purchase_admin_queue"){
    const [queue,cfg]=await Promise.all([
     db.from("energy_purchase_requests").select("id,player_id,network,amount_usdt,energy_points,tx_hash,status,created_at,players(display_name,username,telegram_id)").eq("status","pending").order("created_at",{ascending:true}).limit(100),
     db.from("treasury_config").select("energy_purchase_intake_enabled,bep20_address,min_bep20_confirmations").eq("id",true).single()
    ]);
    if(queue.error||cfg.error||!cfg.data)return reply({error:"No se pudo cargar la cola de compras de energía."},500);
    return reply({ok:true,data:queue.data||[],intakeEnabled:cfg.data.energy_purchase_intake_enabled,address:cfg.data.bep20_address,minConfirmations:cfg.data.min_bep20_confirmations});
   }
   const requestId=typeof body.requestId==="string"?body.requestId:"";
   if(!isUuid(requestId)||typeof body.approve!=="boolean")return reply({error:"Solicitud de revisión no válida."},400);
   const {data:purchase,error:purchaseError}=await db.from("energy_purchase_requests").select("id,network,amount_usdt,tx_hash,status").eq("id",requestId).maybeSingle();
   if(purchaseError||!purchase)return reply({error:"Compra de energía no encontrada."},404);
   if(purchase.status!=="pending")return reply({error:"La compra ya fue procesada."},409);
   if(!body.approve){
    const {data,error}=await db.rpc("impetu_review_energy_purchase",{p_admin_user_id:auth.user.id,p_request_id:requestId,p_approve:false,p_confirmations:0,p_verification_source:"admin_rejection",p_verification_evidence:{},p_admin_note:typeof body.note==="string"?body.note.slice(0,1000):null});
    if(error)return reply({error:error.message||"No se pudo rechazar la compra."},400);
    return reply({ok:true,data});
   }
   const {data:cfg,error:cfgError}=await db.from("treasury_config").select("bep20_address,min_bep20_confirmations").eq("id",true).single();
   if(cfgError||!cfg)return reply({error:"Configuración de tesorería no disponible."},503);
   const evidence=await verifyIncomingUsdt({network:"BEP20",txHash:purchase.tx_hash,recipient:cfg.bep20_address,amount:"1",minConfirmations:cfg.min_bep20_confirmations});
   if(!evidence.verified)return reply({ok:false,verified:false,error:"No se pudo verificar la compra en BNB Smart Chain: "+evidence.reason,evidence},422);
   const {data,error}=await db.rpc("impetu_review_energy_purchase",{p_admin_user_id:auth.user.id,p_request_id:requestId,p_approve:true,p_confirmations:evidence.confirmations,p_verification_source:evidence.verificationSource,p_verification_evidence:evidence,p_admin_note:typeof body.note==="string"?body.note.slice(0,1000):null});
   if(error)return reply({error:error.message||"La verificación pasó, pero no se pudo acreditar la reserva."},400);
   return reply({ok:true,verified:true,evidence,data});
  }
  const {data:player,error:playerError}=await db.from("players").select("id,status").eq("auth_user_id",auth.user.id).maybeSingle();
  if(playerError||!player||player.status!=="active")return reply({error:"Jugador no activo."},403);
  if(action==="energy_purchase_info"){
   const [cfg,state]=await Promise.all([
    db.from("treasury_config").select("energy_purchase_intake_enabled,bep20_address,min_bep20_confirmations").eq("id",true).single(),
    db.from("game_states").select("energy,purchased_energy").eq("player_id",player.id).maybeSingle()
   ]);
   if(cfg.error||!cfg.data||state.error)return reply({error:"No se pudo consultar la configuración de energía."},503);
   return reply({ok:true,data:{enabled:!!cfg.data.energy_purchase_intake_enabled,address:cfg.data.bep20_address,minConfirmations:cfg.data.min_bep20_confirmations,energy:Number(state.data?.energy??100),purchasedEnergy:Number(state.data?.purchased_energy||0)}});
  }
  if(action==="energy_purchase_history"){
   const {data,error}=await db.from("energy_purchase_requests").select("id,network,amount_usdt,energy_points,tx_hash,status,created_at,reviewed_at,credited_at").eq("player_id",player.id).order("created_at",{ascending:false}).limit(25);
   if(error)return reply({error:"No se pudo consultar el historial de compras de energía."},500);
   return reply({ok:true,data:data||[]});
  }
  if(action==="energy_purchase_submit"){
   const txHash=normalizeTx(body.txHash);if(!txHash)return reply({error:"TXID BEP20 no válido."},400);
   const {data,error}=await db.rpc("impetu_create_energy_purchase_request",{p_player_id:player.id,p_tx_hash:txHash});
   if(error)return reply({error:error.message||"No se pudo registrar la compra de energía."},error.message?.includes("habilitada")?423:400);
   return reply({ok:true,data},201);
  }
  if(action==="energy_purchase_claim"){
   const {data,error}=await db.rpc("impetu_claim_purchased_energy",{p_player_id:player.id});
   if(error)return reply({error:error.message||"No se pudo aplicar la reserva de energía."},400);
   return reply({ok:true,data});
  }
  return reply({error:"Acción no permitida."},400);
 }catch(error){console.error("energy-api unexpected error",error);return reply({error:"Error interno de compras de energía."},500);}
});