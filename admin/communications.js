import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cfg=window.IMPETU_SUPABASE_CONFIG;
const supabase=createClient(cfg.url,cfg.anonKey);
const $=id=>document.getElementById(id);
let currentDraft=null;
let idempotencyKey=crypto.randomUUID().replaceAll("-","");
const invoke=async body=>{
 const {data,error}=await supabase.functions.invoke("telegram-publisher",{body});
 if(error)throw new Error(error.message||"Error de conexión");
 if(data?.error||data?.ok===false)throw new Error(data.error||"Operación no completada");
 return data;
};
const msg=(id,value)=>$(id).textContent=value||"";
const show=logged=>{
 $("login").classList.toggle("hidden",logged);
 $("dashboard").classList.toggle("hidden",!logged);
 $("logout").classList.toggle("hidden",!logged);
};
function channelFields(){
 const payment=$("channel").value==="payments";
 $("paymentFields").classList.toggle("hidden",!payment);
 $("normalFields").classList.toggle("hidden",payment);
 $("previewPanel").classList.add("hidden");
 currentDraft=null;
}
async function history(){
 const r=await invoke({action:"list"});
 const host=$("history");host.replaceChildren();
 if(!r.publications?.length){host.textContent="Todavía no hay publicaciones registradas.";return;}
 for(const item of r.publications){
  const el=document.createElement("article");el.className="entry";
  const name={payments:"Pagos comprobados",community:"Comunidad",news:"Noticias"}[item.channel]||item.channel;
  const status={draft:"BORRADOR",publishing:"EN PROCESO",published:"PUBLICADO",failed:"FALLIDO",uncertain:"RESULTADO INCIERTO"}[item.status]||item.status;
  const title=document.createElement("strong");title.textContent=name+" · "+status;
  const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString();
  const body=document.createElement("div");body.textContent=item.message_text;
  el.append(title,date,body);
  if(item.error_message){const err=document.createElement("small");err.textContent="Detalle: "+item.error_message;el.append(err);}
  host.append(el);
 }
}
$("channel").addEventListener("change",channelFields);
$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault();msg("loginMsg","Validando acceso…");
 const {error}=await supabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});
 if(error){msg("loginMsg",error.message);return;}
 try{await invoke({action:"list"});show(true);await history();}
 catch(err){await supabase.auth.signOut();msg("loginMsg",err.message);}
});
$("logout").onclick=async()=>{await supabase.auth.signOut();show(false);};
$("saveDraft").onclick=async()=>{
 $("saveDraft").disabled=true;msg("draftMsg","Guardando borrador…");
 try{
  const channel=$("channel").value;
  const payload={action:"create_draft",channel,idempotency_key:idempotencyKey};
  if(channel==="payments"){
   payload.payment={amount:$("paymentAmount").value,network:$("paymentNetwork").value,txid:$("paymentTx").value.trim(),date:$("paymentDate").value};
   payload.payment_confirmed=$("paymentConfirmed").checked;
  }else payload.message_text=$("message").value;
  const r=await invoke(payload);currentDraft=r.publication;
  $("previewText").textContent=currentDraft.message_text;
  $("previewPanel").classList.remove("hidden");
  $("publishConfirmed").checked=false;$("publishButton").disabled=true;
  msg("draftMsg","Borrador guardado. Todavía no se ha enviado a Telegram.");
  idempotencyKey=crypto.randomUUID().replaceAll("-","");
  await history();
 }catch(err){msg("draftMsg",err.message);}
 finally{$("saveDraft").disabled=false;}
};
$("publishConfirmed").onchange=()=>{$("publishButton").disabled=!$("publishConfirmed").checked;};
$("publishButton").onclick=async()=>{
 if(!currentDraft||!$("publishConfirmed").checked)return;
 if(!confirm("¿Publicar ahora en el canal oficial? Esta acción no se puede deshacer."))return;
 $("publishButton").disabled=true;msg("draftMsg","Enviando y registrando…");
 try{
  const r=await invoke({action:"publish",id:currentDraft.id,confirm_publish:true});
  msg("draftMsg",r.message||"Publicado y registrado.");currentDraft=null;
  $("previewPanel").classList.add("hidden");await history();
 }catch(err){msg("draftMsg",err.message);await history();}
 finally{$("publishButton").disabled=true;}
};
$("refresh").onclick=()=>history().catch(e=>msg("draftMsg",e.message));
