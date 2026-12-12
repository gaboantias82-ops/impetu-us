import { createClient } from "npm:@supabase/supabase-js@2";
const allowedOrigins=new Set(["https://impetu-us-game-git-feat-treasury-payout-lifecycle-jesustime.vercel.app"]);
const corsFor=(origin:string|null)=>({
 "Access-Control-Allow-Origin":origin&&allowedOrigins.has(origin)?origin:"https://impetu-us-game-git-feat-treasury-payout-lifecycle-jesustime.vercel.app",
 "Vary":"Origin",
 "Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS"
});
const reply=(body:unknown,status=200,origin:string|null=null)=>new Response(JSON.stringify(body),{status,headers:{...corsFor(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});
const TOKEN="0x55d398326f99059fF775485246999027B3197955";
function decode(v:string){const h=v.toLowerCase().replace(/^0x/,""),o=Number(BigInt("0x"+h.slice(0,64))),s=o*2,n=Number(BigInt("0x"+h.slice(s,s+64))),b=new Uint8Array(n);for(let i=0;i<n;i++)b[i]=parseInt(h.slice(s+64+i*2,s+66+i*2),16);return new TextDecoder().decode(b)}
async function rpc(url:string,method:string,params:unknown[]){const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error("RPC HTTP "+r.status);const d=await r.json();if(d.error||d.result===undefined)throw new Error("Respuesta JSON-RPC inválida");return d.result}
Deno.serve(async req=>{
 const origin=req.headers.get("Origin");if(req.method==="OPTIONS")return new Response("ok",{headers:corsFor(origin)});if(req.method!=="POST")return reply({error:"Método no permitido"},405,origin);
 try{
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!anon||!service)return reply({error:"Configuración interna incompleta"},500,origin);
  const h=req.headers.get("Authorization")||"",token=h.startsWith("Bearer ")?h.slice(7):"";if(!token)return reply({error:"Sesión no válida"},401,origin);
  const uc=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}}),{data:a,error:ae}=await uc.auth.getUser(token);if(ae||!a.user)return reply({error:"Sesión expirada"},401,origin);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),{data:admin,error:ad}=await db.from("admin_users").select("role,is_active").eq("user_id",a.user.id).maybeSingle();
  if(ad||!admin?.is_active||!["super_admin","admin","finance"].includes(admin.role))return reply({error:"Solo tesorería autorizada puede ejecutar esta acción."},403,origin);
  await req.json().catch(()=>({}));
  const {data:c,error:ce}=await db.from("treasury_config").select("trc20_address,bep20_address,min_trc20_confirmations,min_bep20_confirmations,deposit_intake_enabled,auto_credit_enabled").eq("id",true).single();if(ce||!c)return reply({error:"Configuración de tesorería no disponible."},503,origin);
  const out:any={checkedAt:new Date().toISOString(),depositsCurrentlyEnabled:c.deposit_intake_enabled,autoCreditCurrentlyEnabled:c.auto_credit_enabled,tron:{ok:false,keyConfigured:!!Deno.env.get("TRONGRID_API_KEY"),addressConfigured:!!c.trc20_address,minimumConfirmations:c.min_trc20_confirmations},bsc:{ok:false,rpcConfigured:!!Deno.env.get("BSC_RPC_URL"),addressConfigured:!!c.bep20_address,minimumConfirmations:c.min_bep20_confirmations}};
  const key=Deno.env.get("TRONGRID_API_KEY");if(key&&c.trc20_address)try{const base=Deno.env.get("TRONGRID_BASE_URL")||"https://api.trongrid.io",r=await fetch(base+"/walletsolidity/getnowblock",{method:"POST",headers:{"TRON-PRO-API-KEY":key,"content-type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)}),d=await r.json(),height=Number(d?.block_header?.raw_data?.number);if(!r.ok||!Number.isSafeInteger(height)||height<1)throw new Error("No se obtuvo altura de bloque solidificado");out.tron={...out.tron,ok:true,latestSolidifiedBlock:height}}catch(e){out.tron={...out.tron,error:e instanceof Error?e.message:"Error TRONGrid"}}
  const bsc=Deno.env.get("BSC_RPC_URL");if(bsc&&c.bep20_address)try{const chain=await rpc(bsc,"eth_chainId",[]);if(BigInt(chain)!==56n)throw new Error("El RPC no es BNB Smart Chain mainnet (chainId 56)");const [s,d,n]=await Promise.all([rpc(bsc,"eth_call",[{to:TOKEN,data:"0x95d89b41"},"latest"]),rpc(bsc,"eth_call",[{to:TOKEN,data:"0x313ce567"},"latest"]),rpc(bsc,"eth_blockNumber",[])]);const symbol=decode(String(s)),decimals=Number(BigInt(d));if(symbol.toUpperCase()!=="USDT"||decimals!==18)throw new Error("El contrato BEP20 no coincide con USDT de 18 decimales");out.bsc={...out.bsc,ok:true,chainId:56,token:"USDT",decimals,latestBlock:Number(BigInt(n))}}catch(e){out.bsc={...out.bsc,error:e instanceof Error?e.message:"Error BSC RPC"}}
  const ready=!!(out.tron.ok&&out.bsc.ok);
  return reply({ok:true,diagnostics:out,bothNetworksReady:ready,intakeEnabled:out.depositsCurrentlyEnabled,note:"Diagnóstico de solo lectura. No modifica la recepción, no acredita saldos y no mueve fondos."},200,origin)
 }catch(e){return reply({error:e instanceof Error?e.message:"Error interno"},500,origin)}
});