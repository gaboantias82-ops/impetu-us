import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cfg = window.IMPETU_SUPABASE_CONFIG;
const supabase = createClient(cfg.url, cfg.anonKey);
const $ = (id) => document.getElementById(id);
let busy = false;
const money = (n,asset="USDT") => Number(n || 0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:8}) + " " + asset;
async function callEnergy(action, extra={}) {
  const {data,error}=await supabase.functions.invoke("energy-api",{body:{action,...extra}});
  if(error) throw new Error(error.message || "Error de conexión con compras de energía");
  if(data?.error || data?.ok===false) throw new Error(data.error || "Operación de energía no completada");
  return data;
}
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
  const [summary,queue,payouts,energy]=await Promise.all([call("treasury_summary"),call("deposit_queue"),call("payout_queue"),callEnergy("energy_purchase_admin_queue")]);
  $("pendingCount").textContent=summary.data.pendingDeposits;
  $("openPayouts").textContent=summary.data.openPayouts;
  $("available").textContent=money(summary.data.playerAvailableUsdt);
  $("pendingBalance").textContent=money(summary.data.playerPendingUsdt);
  $("safetyStatus").textContent="Recepción de depósitos: "+(summary.data.depositIntakeEnabled?"HABILITADA":"DESACTIVADA")+" · Auto-crédito: "+(summary.data.autoCreditEnabled?"HABILITADO":"DESACTIVADO");
  $("depositIntakeState").textContent=summary.data.depositIntakeEnabled?"HABILITADOS":"DESACTIVADOS";
  $("withdrawalIntakeState").textContent=summary.data.withdrawalIntakeEnabled?"HABILITADOS":"DESACTIVADOS";
  $("toggleDepositIntake").textContent=summary.data.depositIntakeEnabled?"Desactivar depósitos":"Activar depósitos";
  $("toggleWithdrawalIntake").textContent=summary.data.withdrawalIntakeEnabled?"Desactivar retiros":"Activar retiros";
  $("toggleDepositIntake").classList.toggle("danger",summary.data.depositIntakeEnabled);
  $("toggleWithdrawalIntake").classList.toggle("danger",summary.data.withdrawalIntakeEnabled);
  $("networkConfig").innerHTML=`<div class="rowitem"><div><strong>BNB Smart Chain · BEP20</strong><div class="mono">${escapeHtml(summary.data.bep20Address)}</div></div><small>Mínimo ${summary.data.minBep20Confirmations} confirmaciones</small></div>`;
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
  $("energyIntakeState").textContent = energy.intakeEnabled ? "RECEPCIÓN HABILITADA" : "RECEPCIÓN DESACTIVADA";
  const energyHost=$("energyPurchaseQueue"); energyHost.replaceChildren();
  if(!energy.data.length){energyHost.innerHTML="<p>No hay compras de energía pendientes.</p>";}
  for(const p of energy.data){
   const item=document.createElement("article");item.className="rowitem";
   const details=document.createElement("div");
   const player=p.players?.display_name || p.players?.username || p.players?.telegram_id || p.player_id;
   details.innerHTML=`<strong>${escapeHtml(String(player))} · 1 USDT → 100 puntos</strong><div class="status">BEP20 · PENDIENTE</div><div class="mono">${escapeHtml(p.tx_hash)}</div><small>${new Date(p.created_at).toLocaleString()}</small>`;
   const controls=document.createElement("div");controls.className="actions";
   const approve=document.createElement("button");approve.textContent="Verificar y acreditar 100 puntos";
   approve.onclick=()=>{if(!confirm("Se volverá a verificar el TXID en BNB Smart Chain. Solo se acreditarán 100 puntos si el importe exacto de 1 USDT, el contrato, el destino y las confirmaciones coinciden. ¿Continuar?"))return;runAction(async()=>{const r=await callEnergy("energy_purchase_admin_review",{requestId:p.id,approve:true,note:"Verificado y aprobado desde tesorería"});return "Compra verificada. Reserva acreditada: "+r.data.purchased_energy_reserve+" puntos.";},true)};
   const reject=document.createElement("button");reject.className="danger";reject.textContent="Rechazar";
   reject.onclick=()=>{if(!confirm("¿Rechazar esta solicitud de compra de energía?"))return;runAction(async()=>{await callEnergy("energy_purchase_admin_review",{requestId:p.id,approve:false,note:"Rechazado desde tesorería"});return "Compra de energía rechazada.";},true)};
   controls.append(approve,reject);item.append(details,controls);energyHost.append(item);
  }
  const payoutHost=$("payoutQueue"); payoutHost.replaceChildren();
  if(!payouts.data.length){payoutHost.innerHTML="<p>No hay retiros abiertos.</p>";}
  for(const p of payouts.data){
   const item=document.createElement("article");item.className="rowitem";
   const details=document.createElement("div");
   const player=p.players?.display_name || p.players?.username || p.players?.telegram_id || p.player_id;
   const gross=p.gross_amount_us ? money(Number(p.gross_amount_us)/1000) : "—";
   details.innerHTML=`<strong>${escapeHtml(String(player))} · Neto: ${money(p.amount,p.asset_code)}</strong>
    <div class="status">${escapeHtml(p.network)} · ${escapeHtml(p.status)} · Desbloqueo: ${escapeHtml(p.unlock_status || "sin datos")}</div>
    <div>Bruto: ${gross} · Mantenimiento 20%: ${money(p.maintenance_fee_usdt)} · Desbloqueo 10%: ${money(p.unlock_fee_usdt)}</div>
    <div>Reembolso desbloqueo: ${escapeHtml(p.unlock_refund_status || "no corresponde")}${p.unlock_refund_tx_hash ? " · TXID: " + escapeHtml(p.unlock_refund_tx_hash) : ""}${p.unlock_refunded_at ? " · Registrado: " + new Date(p.unlock_refunded_at).toLocaleString() : ""}</div>
    <div class="mono">Destino: ${escapeHtml(p.destination_address)}</div>
    ${p.unlock_tx_hash?`<div class="mono">TXID desbloqueo: ${escapeHtml(p.unlock_tx_hash)}</div>`:""}
    ${p.transaction_hash?`<div class="mono">TXID pago: ${escapeHtml(p.transaction_hash)}</div>`:""}
    <small>Creado: ${new Date(p.created_at).toLocaleString()}${p.paid_at?" · Pagado: "+new Date(p.paid_at).toLocaleString():""}</small>`;
   const controls=document.createElement("div");controls.className="actions";
   if(p.status==="rejected" && p.unlock_status==="verified" && p.unlock_refund_status==="pending"){
    const refund=document.createElement("button");refund.textContent="Registrar reembolso 10%";
    refund.onclick=()=>{if(!confirm("Confirma que YA enviaste manualmente al jugador el reembolso exacto de "+money(p.unlock_fee_usdt)+" por la red "+p.network+". Esta acción solo registra el TXID; no transfiere fondos."))return;const tx=prompt("Introduce el TXID de la transferencia de reembolso ya realizada:");if(!tx)return;runAction(async()=>{await call("payout_review",{payoutId:p.id,payoutAction:"refund_unlock",transactionHash:tx,note:"Reembolso manual del desbloqueo registrado desde tesorería"});return "Reembolso manual registrado con TXID."},true)};
    controls.append(refund);
   }
   if(p.status==="requested"){
    const approve=document.createElement("button");approve.textContent="Aprobar";
    approve.onclick=()=>{if(confirm("¿Aprobar este retiro? Esto NO envía fondos; solo autoriza el pago manual."))runAction(async()=>{await call("payout_review",{payoutId:p.id,payoutAction:"approve",note:"Aprobado desde tesorería"});return "Retiro aprobado. Ejecuta el pago manualmente cuando corresponda."},true)};
    controls.append(approve);
   }
   if(["requested","under_review","approved","processing"].includes(p.status)){
    const reject=document.createElement("button");reject.className="danger";reject.textContent="Rechazar";
    reject.onclick=()=>{if(confirm("¿Rechazar el retiro? Si tenía saldo reservado, se devolverá al jugador."))runAction(async()=>{await call("payout_review",{payoutId:p.id,payoutAction:"reject",note:"Rechazado desde tesorería"});return "Retiro rechazado; la reserva se liberó si existía."},true)};
    controls.append(reject);
   }
   if(["approved","processing"].includes(p.status)){
    const paid=document.createElement("button");paid.textContent="Registrar pago manual";
    paid.onclick=()=>{if(!confirm("Confirma que YA realizaste manualmente la transferencia USDT al destino indicado. Este botón solo registra el comprobante; no envía fondos."))return;const tx=prompt("Introduce el TXID de la transferencia ya realizada:");if(!tx)return;runAction(async()=>{await call("payout_review",{payoutId:p.id,payoutAction:"paid",transactionHash:tx,note:"Pago manual registrado desde tesorería"});return "Pago manual registrado con TXID."},true)};
    controls.append(paid);
   }
   item.append(details,controls);payoutHost.append(item);
  }
  setMessage("actionMsg","");
 }catch(e){setMessage("actionMsg",e.message)}finally{busy=false}
}
async function runAction(fn,refreshAfter=false){if(busy)return;busy=true;setMessage("actionMsg","Procesando y verificando en blockchain…");try{setMessage("actionMsg",await fn())}catch(e){setMessage("actionMsg",e.message)}finally{busy=false}if(refreshAfter)await load()}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();setMessage("loginMsg","Validando acceso…");const {error}=await supabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){setMessage("loginMsg",error.message);return}try{await call("treasury_summary");showDashboard();await load()}catch(err){await supabase.auth.signOut();setMessage("loginMsg",err.message)}});
$("logout").onclick=async()=>{await supabase.auth.signOut();showLogin()};
$("refresh").onclick=load;
async function changeIntake(kind, current){
 const label=kind==="deposits"?"depósitos":"retiros";
 const enabled=!current;
 if(!confirm((enabled?"¿Habilitar":"¿Desactivar")+" la recepción de "+label+"? "+(enabled?"Esto permitirá registrar nuevas solicitudes.":"Esto impedirá nuevas solicitudes.")+" No procesa ni cancela operaciones existentes."))return;
 $("toggleDepositIntake").disabled=true;$("toggleWithdrawalIntake").disabled=true;
 setMessage("intakeControlMsg","Actualizando control independiente de "+label+"…");
 try{
  await call("treasury_set_intake",{kind,enabled});
  setMessage("intakeControlMsg","Control de "+label+" actualizado correctamente.");
  await load();
 }catch(error){setMessage("intakeControlMsg",error.message)}
 finally{$("toggleDepositIntake").disabled=false;$("toggleWithdrawalIntake").disabled=false}
}
$("toggleDepositIntake").onclick=()=>changeIntake("deposits", $("depositIntakeState").textContent==="HABILITADOS");
$("toggleWithdrawalIntake").onclick=()=>changeIntake("withdrawals", $("withdrawalIntakeState").textContent==="HABILITADOS");
$("runDiagnostics").onclick=async()=>{
 if(busy)return;
 if(!confirm("Se consultará BNB Smart Chain (BEP20). Esta prueba NO habilita depósitos ni retiros y NO mueve fondos. ¿Continuar?"))return;
 busy=true;setMessage("diagnosticMsg","Comprobando conexiones y configuración…");$("runDiagnostics").disabled=true;
 try{
  const {data,error}=await supabase.functions.invoke("treasury-diagnostics",{body:{action:"diagnose"}});
  if(error)throw new Error(error.message||"No se pudo ejecutar el diagnóstico. Comprueba la sesión y vuelve a intentarlo.");
  if(data?.error||data?.ok===false)throw new Error(data.error||"El servidor no pudo completar el diagnóstico.");
  const d=data.diagnostics||{};
  const line=(name,n,keyLabel,keyValue)=>{
   const state=n?.ok?"OK":"ERROR";
   const credential=keyLabel+": "+(keyValue?"configurada":"FALTA");
   const address="Dirección: "+(n?.addressConfigured?"configurada":"FALTA");
   const reason=n?.error?("Motivo: "+String(n.error).slice(0,220)):(!n?.ok?"Motivo: configuración incompleta o proveedor sin respuesta":"Bloque: "+(n.latestSolidifiedBlock??n.latestBlock??"verificado"));
   return name+": "+state+"\n"+credential+" · "+address+"\n"+reason;
  };
  setMessage("diagnosticMsg",
   line("BNB Smart Chain · BEP20",d.bsc,"Endpoint RPC",d.bsc?.rpcConfigured)+"\n\n"+
   (d.bsc?.ok?"BEP20 respondió correctamente.":"BEP20 no superó la comprobación.")+"\n"+
   (data.intakeEnabled?"Recepción: HABILITADA":"Recepción: DESACTIVADA")+
   "\nDiagnóstico de solo lectura: no modifica controles ni mueve fondos.");
  busy=false;await load();
 }catch(e){setMessage("diagnosticMsg",e.message)}finally{busy=false;$("runDiagnostics").disabled=false}
};
const {data:{session}}=await supabase.auth.getSession();
if(session){try{await call("treasury_summary");showDashboard();await load()}catch{await supabase.auth.signOut();showLogin()}}
