import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cfg = window.IMPETU_SUPABASE_CONFIG;
const supabase = createClient(cfg.url, cfg.anonKey);
const $ = (id) => document.getElementById(id);
let busy = false;
const money = (n,asset="USDT") => Number(n || 0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:8}) + " " + asset;
async function call(action, extra={}) {
  const {data,error}=await supabase.functions.invoke("deposit-api",{body:{action,...extra}});
  if(error) throw new Error(error.message || "Error de conexión con tesorería");
  if(data?.error || data?.ok===false) throw new Error(data.reason || data.error || "Operación no completada");
  return data;
}
function setMessage(id,msg){$(id).textContent=msg||""}
function showDashboard(){ $("login").classList.add("hidden"); $("dashboard").classList.remove("hidden"); $("logout").classList.remove("hidden"); }
function showLogin(){ $("dashboard").classList.add("hidden"); $("login").classList.remove("hidden"); $("logout").classList.add("hidden"); }
async function load(){
 if(busy)return; busy=true; setMessage("actionMsg","Actualizando…");
 try{
  const [summary,queue,payouts]=await Promise.all([call("treasury_summary"),call("deposit_queue"),call("payout_queue")]);
  $("pendingCount").textContent=summary.data.pendingDeposits;
  $("openPayouts").textContent=summary.data.openPayouts;
  $("available").textContent=money(summary.data.playerAvailableUsdt);
  $("pendingBalance").textContent=money(summary.data.playerPendingUsdt);
  $("safetyStatus").textContent="Recepción de depósitos: "+(summary.data.depositIntakeEnabled?"HABILITADA":"DESACTIVADA")+" · Auto-crédito: "+(summary.data.autoCreditEnabled?"HABILITADO":"DESACTIVADO");
  $("networkConfig").innerHTML=`<div class="rowitem"><div><strong>TRON · TRC20</strong><div class="mono">${escapeHtml(summary.data.trc20Address)}</div></div><small>Mínimo ${summary.data.minTrc20Confirmations} confirmaciones</small></div><div class="rowitem"><div><strong>BNB Smart Chain · BEP20</strong><div class="mono">${escapeHtml(summary.data.bep20Address)}</div></div><small>Mínimo ${summary.data.minBep20Confirmations} confirmaciones</small></div>`;
  const host=$("queue"); host.replaceChildren();
  if(!queue.data.length){host.innerHTML="<p>No hay depósitos pendientes.</p>";}
  for(const d of queue.data){
   const item=document.createElement("article");item.className="rowitem";
   const details=document.createElement("div");
   const player=d.players?.display_name || d.players?.username || d.players?.telegram_id || d.player_id;
   details.innerHTML=`<strong>${escapeHtml(String(player))} · ${money(d.amount_usdt)}</strong><div class="status">${escapeHtml(d.network)} · PENDIENTE</div><div class="mono">${escapeHtml(d.tx_hash)}</div><small>${new Date(d.created_at).toLocaleString()}</small>`;
   const controls=document.createElement("div");controls.className="actions";
   const verify=document.createElement("button");verify.className="secondary";verify.textContent="Verificar TX";
   const approve=document.createElement("button");approve.textContent="Verificar y aprobar";
   const reject=document.createElement("button");reject.className="danger";reject.textContent="Rechazar";
   verify.onclick=()=>runAction(async()=>{const r=await call("deposit_verify",{depositId:d.id});return "Verificación blockchain correcta · "+r.evidence.confirmations+" confirmaciones.";});
   approve.onclick=()=>runAction(async()=>{const r=await call("deposit_review",{depositId:d.id,approve:true});return "Depósito verificado y acreditado: "+money(r.data.credited_amount_usdt);},true);
   reject.onclick=()=>runAction(async()=>{await call("deposit_review",{depositId:d.id,approve:false,note:"Rechazado desde panel de tesorería"});return "Depósito rechazado.";},true);
   controls.append(verify,approve,reject);item.append(details,controls);host.append(item);
  }
  const payoutHost=$("payoutQueue"); payoutHost.replaceChildren();
  if(!payouts.data.length){payoutHost.innerHTML="<p>No hay retiros abiertos.</p>";}
  for(const p of payouts.data){
   const item=document.createElement("article");item.className="rowitem";
   const details=document.createElement("div");
   const player=p.players?.display_name || p.players?.username || p.players?.telegram_id || p.player_id;
   details.innerHTML=`<strong>${escapeHtml(String(player))} · ${money(p.amount,p.asset_code)}</strong><div class="status">${escapeHtml(p.network)} · ${escapeHtml(p.status)}</div><div class="mono">${escapeHtml(p.destination_address)}</div><small>${new Date(p.created_at).toLocaleString()}</small>`;
   item.append(details);payoutHost.append(item);
  }
  setMessage("actionMsg","");
 }catch(e){setMessage("actionMsg",e.message)}finally{busy=false}
}
async function runAction(fn,refreshAfter=false){if(busy)return;busy=true;setMessage("actionMsg","Procesando y verificando en blockchain…");try{setMessage("actionMsg",await fn())}catch(e){setMessage("actionMsg",e.message)}finally{busy=false}if(refreshAfter)await load()}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();setMessage("loginMsg","Validando acceso…");const {error}=await supabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){setMessage("loginMsg",error.message);return}try{await call("treasury_summary");showDashboard();await load()}catch(err){await supabase.auth.signOut();setMessage("loginMsg",err.message)}});
$("logout").onclick=async()=>{await supabase.auth.signOut();showLogin()};
$("refresh").onclick=load;
$("runDiagnostics").onclick=async()=>{
 if(busy)return;
 if(!confirm("Se consultarán TRONGrid y BNB Smart Chain. Si ambas redes responden correctamente, se habilitará la recepción de solicitudes de depósito. El crédito seguirá siendo manual. ¿Continuar?"))return;
 busy=true;setMessage("diagnosticMsg","Comprobando conexiones y configuración…");$("runDiagnostics").disabled=true;
 try{
  const {data,error}=await supabase.functions.invoke("treasury-diagnostics",{body:{action:"enable_intake"}});
  if(error)throw new Error(error.message||"No se pudo ejecutar el diagnóstico");
  if(data?.error||data?.ok===false)throw new Error(data.error||"Las redes no superaron la comprobación");
  const d=data.diagnostics||{};
  setMessage("diagnosticMsg",(d.tron?.ok?"TRONGrid: OK":"TRONGrid: ERROR")+" · "+(d.bsc?.ok?"BNB Smart Chain: OK":"BNB Smart Chain: ERROR")+" · "+(data.intakeEnabled?"Recepción habilitada":"Recepción no habilitada")+". El crédito automático sigue desactivado.");
  busy=false;await load();
 }catch(e){setMessage("diagnosticMsg",e.message)}finally{busy=false;$("runDiagnostics").disabled=false}
};
const {data:{session}}=await supabase.auth.getSession();
if(session){try{await call("treasury_summary");showDashboard();await load()}catch{await supabase.auth.signOut();showLogin()}}
