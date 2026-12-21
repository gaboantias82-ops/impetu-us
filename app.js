(() => {
  const byId=id=>document.getElementById(id);
  const tg = window.Telegram && window.Telegram.WebApp;
  const requestId = () => window.crypto?.randomUUID?.() || ("impetu-" + Date.now() + "-" + Math.random().toString(36).slice(2));
  if (tg) {
    tg.ready();
    try {
      const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (user) {
        const name = user.first_name || user.username || "Jugador";
        ["playerName","profileName"].forEach(id => { const el=document.getElementById(id); if(el) el.textContent=name; });
        ["playerInitial","profileInitial"].forEach(id => { const el=document.getElementById(id); if(el) el.textContent=name.charAt(0).toUpperCase(); });
        const photo=document.getElementById("profilePhoto");
        if(photo && user.photo_url){ photo.src=user.photo_url; photo.hidden=false; const fallback=document.getElementById("profileInitial"); if(fallback) fallback.style.visibility="hidden"; }
        const profileEntryAvatar = document.querySelector(".profile-entry-avatar");
        if (profileEntryAvatar) profileEntryAvatar.textContent = name.charAt(0).toUpperCase();
      }
    } catch (_) {}
  }
  const toast = document.getElementById("toast");
  let toastTimer;
  function notify(message) {
    toast.textContent=message; toast.classList.add("show"); clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toast.classList.remove("show"),2600);
    if(tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
  }
  const views = {
    inicio: null,
    trabajar: document.getElementById("workView"),
    negocios: document.getElementById("businessView"),
    energia: document.getElementById("energyView"),
    recompensas: document.getElementById("rewardsView"),
    mercado: document.getElementById("marketView"),
    perfil: document.getElementById("profileView"),
    tareas: document.getElementById("tasksView"),
    moonetix: document.getElementById("moonetixView"),
    publicidad: document.getElementById("adsunView"),
    comunidad: document.getElementById("communityView"),
    retiros: document.getElementById("withdrawalsView")
  };
  const homeItems = [...document.querySelectorAll("[data-home-content]")];
  const onboardingKey = "impetu_onboarding_v1:" + (tg?.initDataUnsafe?.user?.id || "device");
  const onboarding = {profile:false,work:false,market:false};
  try { Object.assign(onboarding, JSON.parse(localStorage.getItem(onboardingKey) || "{}")); } catch (_) {}
  function saveOnboarding() {
    try { localStorage.setItem(onboardingKey, JSON.stringify(onboarding)); } catch (_) {}
    renderOnboarding();
  }
  function completeOnboardingStep(step) {
    if (!Object.prototype.hasOwnProperty.call(onboarding, step) || onboarding[step]) return;
    onboarding[step] = true;
    saveOnboarding();
    const done = Object.values(onboarding).filter(Boolean).length;
    notify(done === 3 ? "¡Recorrido inicial completado! Ya conoces los primeros movimientos de ÍMPETU." : "Paso completado. Tu recorrido va por " + done + "/3.");
  }
  function renderOnboarding() {
    const steps = ["profile","work","market"];
    const done = steps.filter(step => onboarding[step]).length;
    const count = document.getElementById("onboardingCount");
    const fill = document.getElementById("onboardingProgressFill");
    const bar = document.getElementById("onboardingProgress");
    const message = document.getElementById("onboardingMessage");
    if(count) count.textContent = done + "/3";
    if(fill) fill.style.width = (done/3*100) + "%";
    if(bar) bar.setAttribute("aria-valuenow", String(done));
    steps.forEach(step => {
      const card = document.querySelector('[data-onboarding-card="' + step + '"]');
      const status = document.getElementById("onboardingStatus" + step[0].toUpperCase() + step.slice(1));
      const button = document.querySelector('[data-onboarding-step="' + step + '"]');
      if(card) card.classList.toggle("is-complete", !!onboarding[step]);
      if(status) status.textContent = onboarding[step] ? "COMPLETADO ✓" : "PENDIENTE";
      if(button) button.textContent = onboarding[step] ? "VOLVER A ABRIR ↗" : ({profile:"ABRIR PERFIL ↗",work:"IR A TRABAJAR ↗",market:"EXPLORAR MERCADO ↗"}[step]);
    });
    if(message) message.textContent = done === 3 ? "¡Excelente! Completaste tu ruta inicial. Sigue construyendo tu imperio." : "Llevas " + done + " de 3 pasos. El recorrido se conserva en este dispositivo.";
  }
  document.querySelectorAll("[data-onboarding-step]").forEach(button => button.addEventListener("click", () => navigate(({profile:"perfil",work:"trabajar",market:"mercado"})[button.dataset.onboardingStep])));
  renderOnboarding();
  let withdrawalsSwipeLocked = false;
  let withdrawalsTouchY = null;
  function setWithdrawalsSwipeLock(enabled) {
    withdrawalsSwipeLocked = !!enabled;
    document.body.classList.toggle("impetu-withdrawals-active", withdrawalsSwipeLocked);
    if (!tg) return;
    try {
      if (withdrawalsSwipeLocked && typeof tg.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
      else if (!withdrawalsSwipeLocked && typeof tg.enableVerticalSwipes === "function") tg.enableVerticalSwipes();
    } catch (_) {}
  }
  // Fallback for Telegram WebViews that do not implement disableVerticalSwipes:
  // stop only the downward overscroll at the document's top while Retiros is open.
  document.addEventListener("touchstart", event => {
    if (withdrawalsSwipeLocked && event.touches && event.touches.length === 1) withdrawalsTouchY = event.touches[0].clientY;
    else withdrawalsTouchY = null;
  }, {passive:true,capture:true});
  document.addEventListener("touchmove", event => {
    if (!withdrawalsSwipeLocked || withdrawalsTouchY === null || !event.touches || event.touches.length !== 1) return;
    const nextY = event.touches[0].clientY;
    const movingDown = nextY > withdrawalsTouchY;
    withdrawalsTouchY = nextY;
    const withdrawalsView = byId("withdrawalsView");
    const target = event.target instanceof Element ? event.target : null;
    const atWithdrawalsTop = withdrawalsView && withdrawalsView.scrollTop <= 1;
    if (movingDown && atWithdrawalsTop && target && !target.closest("input,textarea,select,[contenteditable=true]")) {
      if (event.cancelable) event.preventDefault();
    }
  }, {passive:false,capture:true});
  document.addEventListener("touchend", () => { withdrawalsTouchY = null; }, {passive:true,capture:true});
  document.addEventListener("touchcancel", () => { withdrawalsTouchY = null; }, {passive:true,capture:true});
  function navigate(action) {
    setWithdrawalsSwipeLock(action === "retiros");
    if (!Object.prototype.hasOwnProperty.call(views, action)) { notify("Esta sección aún no está disponible."); return; }
    if (action !== "trabajar" && running) void finishArcade(false);
    homeItems.forEach(el => el.hidden = action !== "inicio");
    Object.entries(views).forEach(([key,view]) => { if(view) view.hidden = key !== action; });
    document.querySelectorAll(".nav-item").forEach(item => {
      const key = item.dataset.action;
      item.classList.toggle("active", key === action || (action === "negocios" && key === "negocios"));
    });
    const view=views[action];
    if(action==="retiros") window.dispatchEvent(new Event("impetu:withdrawals-open"));
    if(action==="energia") void refreshEnergyPurchaseState();
    if(action==="negocios")renderDemo();
    if(action==="mercado")renderMarket();
    if(action==="comunidad")loadCommunity();
    if(action==="perfil"){renderProfile();refreshProfile(true);}
    if(action==="perfil") completeOnboardingStep("profile");
    if(action==="mercado") completeOnboardingStep("market");
    if(view && !tg) view.scrollIntoView({behavior:"auto",block:"start"});
    else if(action==="inicio" && !tg) window.scrollTo({top:0,behavior:"auto"});
    const messages={
      inicio:"Estás en Inicio.",
      trabajar:"Centro de Trabajo.",
      negocios:"Tu Imperio: catálogo de negocios.",
      energia:"Centro de Energía.",
      recompensas:"Centro de recompensas y economía.",
      mercado:"Mercado de jugadores.",
      perfil:"Tu perfil de jugador.",
      tareas:"Centro de oportunidades y referidos.",
      moonetix:"Centro Moonetix: ofertas patrocinadas con recompensas de energía.",
      comunidad:"Comunidad global conectada al servidor.",
      retiros:"Centro de retiros. Las solicitudes están habilitadas y los pagos se gestionan manualmente desde Tesorería tras su revisión."
    };
    notify(messages[action] || "Sección en preparación.");
  }
  document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click",()=>navigate(button.dataset.action)));
  byId("copyPurchaseAddressButton")?.addEventListener("click",async()=>{const address=byId("purchaseDepositAddress")?.textContent?.trim()||"";if(!/^0x[0-9a-fA-F]{40}$/.test(address)){notify("La dirección BEP20 todavía no está disponible.");return;}try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(address);}else{const field=document.createElement("textarea");field.value=address;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("copy_failed");}notify("Dirección BEP20 copiada. Verifica la red antes de transferir.");}catch(_){notify("No se pudo copiar automáticamente. Mantén pulsada la dirección para copiarla.");}});
  byId("energyPackPreviewButton")?.addEventListener("click",()=>{const preview=byId("energyPackPreview"),button=byId("energyPackPreviewButton");if(!preview||!button)return;preview.hidden=!preview.hidden;button.setAttribute("aria-expanded",String(!preview.hidden));notify(preview.hidden?"Opciones de compra cerradas.":(energyPurchaseState?.enabled?"Compra activa: 1 USDT por BEP20 acredita 100 puntos tras revisión manual.":"La recepción de compras está desactivada temporalmente."));});
  let energyPurchaseState = null;
  const energyStatusLabel = (status) => ({pending:"Pendiente de verificación",credited:"Acreditada",rejected:"Rechazada"}[status] || status || "Pendiente");
  function renderEnergyPurchaseState() {
    const state = energyPurchaseState || {};
    const reserve = Number(state.purchasedEnergy || 0);
    if (byId("energyPurchasedReserve")) byId("energyPurchasedReserve").textContent = reserve.toLocaleString("es-ES");
    const claim = byId("energyClaimButton");
    if (claim) {
      const room = Math.max(0,100-Number(demo.energy||0));
      claim.disabled = reserve < 1 || room < 1;
      claim.textContent = reserve > 0 ? (room > 0 ? "APLICAR " + Math.min(room,reserve) + " PUNTOS A MI ENERGÍA" : "ENERGÍA COMPLETA · RESERVA CONSERVADA") : "NO HAY ENERGÍA COMPRADA EN RESERVA";
    }
    const address = String(state.address || "");
    if (byId("energyDepositAddress")) byId("energyDepositAddress").textContent = /^0x[0-9a-fA-F]{40}$/.test(address) ? address : "Dirección BEP20 no disponible. No envíes fondos.";
    if (byId("copyEnergyAddressButton")) byId("copyEnergyAddressButton").disabled = !/^0x[0-9a-fA-F]{40}$/.test(address);
    const submit = byId("energyPurchaseSubmitButton");
    if (submit) {
      submit.disabled = !Boolean(state.enabled);
      submit.textContent = state.enabled ? "REGISTRAR COMPRA DE ENERGÍA" : "COMPRAS DE ENERGÍA DESACTIVADAS EN VISTA PREVIA";
    }
    if (byId("energyPurchaseMessage")) byId("energyPurchaseMessage").textContent = state.enabled ? "RECEPCIÓN ACTIVA · 1 USDT por BEP20 = 100 puntos. La reserva se acredita únicamente después de verificar el TXID y aprobarlo manualmente en Tesorería." : "Las compras de energía están desactivadas temporalmente. No envíes USDT hasta que Tesorería las habilite.";
    const host = byId("energyPurchaseHistory");
    if (host && Array.isArray(state.history)) {
      host.replaceChildren();
      if (!state.history.length) host.textContent = "Todavía no tienes compras de energía registradas.";
      state.history.forEach((p) => {
        const row = document.createElement("article");
        row.style.cssText = "padding:10px 0;border-top:1px solid rgba(160,180,210,.2)";
        const title = document.createElement("strong");
        title.textContent = "1 USDT · 100 puntos · " + energyStatusLabel(p.status);
        const detail = document.createElement("div");
        detail.textContent = "BEP20 · " + new Date(p.created_at).toLocaleString("es-ES");
        row.append(title,detail); host.append(row);
      });
    }
  }
  // Adsun Reward 50567 — dedicated tab; server callback is the only reward authority.
  let adsunRewardController = null, adsunRewardBusy = false;
  const adsunRewardButton = byId("adsunRewardButton");
  const adsunRewardMessage = byId("adsunRewardMessage");
  function setAdsunMessage(message) { if (adsunRewardMessage) adsunRewardMessage.textContent = message; }
  adsunRewardButton?.addEventListener("click", async () => {
    if (adsunRewardBusy) return;
    if (!tg || !tg.initData || !serverReady || !window.IMPETU_API) {
      setAdsunMessage("Abre ÍMPETU US desde Telegram y espera la sincronización de tu cuenta.");
      notify("Inicia ÍMPETU desde Telegram para ver anuncios."); return;
    }
    if (!window.Adsun?.init) {
      setAdsunMessage("El SDK de Adsun no terminó de cargar. Cierra y vuelve a abrir ÍMPETU.");
      notify("Adsun todavía no está disponible."); return;
    }
    adsunRewardBusy = true; adsunRewardButton.disabled = true; adsunRewardButton.textContent = "CARGANDO ANUNCIO…";
    setAdsunMessage("Buscando un anuncio disponible. La recompensa se valida en el servidor.");
    try {
      if (!adsunRewardController) {
        adsunRewardController = window.Adsun.init({blockId:"50567"});
        adsunRewardController.addEventListener("onReward", async () => {
          setAdsunMessage("Adsun confirmó la visualización. Actualizando tu energía…");
          await refreshEnergyPurchaseState();
          setAdsunMessage("Confirmación recibida. Consulta tu energía disponible; se aplicaron los límites del servidor.");
          notify("Visualización verificada por Adsun.");
        });
        adsunRewardController.addEventListener("onBannerNotFound", () => setAdsunMessage("No hay anuncios disponibles para tu cuenta en este momento. Inténtalo más tarde."));
        adsunRewardController.addEventListener("onNotSuitable", () => setAdsunMessage("Adsun no pudo validar esta visualización. No se entregó energía."));
        adsunRewardController.addEventListener("onNonStopShow", () => setAdsunMessage("Espera un momento antes de solicitar otro anuncio."));
        adsunRewardController.addEventListener("onError", () => setAdsunMessage("Hubo un problema al cargar el anuncio. No se entregó energía."));
      }
      await adsunRewardController.show();
      setAdsunMessage("Solicitud finalizada. Solo recibirás energía si Adsun confirma la visualización y el servidor valida el callback.");
    } catch (result) {
      setAdsunMessage((result?.description || "No se pudo completar el anuncio.") + " No se entregó energía.");
      notify("Anuncio no completado.");
    } finally {
      adsunRewardBusy = false; adsunRewardButton.disabled = false; adsunRewardButton.textContent = "VER ANUNCIO · +5 ⚡";
    }
  });
  async function refreshEnergyPurchaseState() {
    if (!serverReady || !window.IMPETU_ENERGY_API) return;
    try {
      const [info, history] = await Promise.all([
        window.IMPETU_ENERGY_API("energy_purchase_info"),
        window.IMPETU_ENERGY_API("energy_purchase_history")
      ]);
      energyPurchaseState = {...info.data, history:history.data || []};
      if (Number.isFinite(Number(info.data?.energy))) demo.energy = Number(info.data.energy);
      renderDemo();
      renderEnergyPurchaseState();
    } catch (error) {
      if (byId("energyPurchaseMessage")) byId("energyPurchaseMessage").textContent = error.message || "No se pudo consultar la compra de energía.";
    }
  }
  byId("copyEnergyAddressButton")?.addEventListener("click", async () => {
    const address = String(energyPurchaseState?.address || "");
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(address);
      else {
        const field=document.createElement("textarea"); field.value=address; field.setAttribute("readonly","");
        field.style.position="fixed"; field.style.opacity="0"; document.body.appendChild(field); field.select();
        const copied=document.execCommand("copy"); field.remove(); if(!copied) throw new Error("copy_failed");
      }
      notify("Dirección BEP20 copiada. Comprueba la red antes de transferir.");
    } catch (_) { notify("No se pudo copiar automáticamente; mantén pulsada la dirección."); }
  });
  byId("energyPurchaseSubmitButton")?.addEventListener("click", async () => {
    const txHash = byId("energyPurchaseTxHash")?.value.trim() || "";
    if (!/^(?:0x)?[0-9a-fA-F]{64}$/.test(txHash)) { byId("energyPurchaseMessage").textContent = "Introduce un TXID BEP20 válido."; return; }
    if (!energyPurchaseState?.enabled) { byId("energyPurchaseMessage").textContent = "La recepción está desactivada. No envíes fondos."; return; }
    if (!confirm("Confirma que enviaste exactamente 1 USDT por BEP20. Los 100 puntos solo se acreditarán tras verificación y aprobación manual.")) return;
    const button = byId("energyPurchaseSubmitButton"); button.disabled = true;
    byId("energyPurchaseMessage").textContent = "Registrando solicitud para revisión…";
    try {
      await window.IMPETU_ENERGY_API("energy_purchase_submit", {txHash});
      byId("energyPurchaseMessage").textContent = "Solicitud registrada. La compra está pendiente de verificación y aprobación manual.";
      byId("energyPurchaseTxHash").value = "";
      await refreshEnergyPurchaseState();
    } catch (error) { byId("energyPurchaseMessage").textContent = error.message || "No se pudo registrar la compra."; }
    finally { renderEnergyPurchaseState(); }
  });
  byId("energyClaimButton")?.addEventListener("click", async () => {
    if (!energyPurchaseState?.purchasedEnergy || !window.IMPETU_ENERGY_API) return;
    const button = byId("energyClaimButton"); button.disabled = true;
    try {
      const result = await window.IMPETU_ENERGY_API("energy_purchase_claim");
      demo.energy = Number(result.data.energy || 0);
      energyPurchaseState.purchasedEnergy = Number(result.data.purchased_energy || 0);
      if (byId("energyReserveMessage")) byId("energyReserveMessage").textContent = result.data.applied > 0
        ? "Se aplicaron " + result.data.applied + " puntos. La reserva restante se conserva."
        : "Tu energía está completa. Los puntos siguen guardados en la reserva.";
      renderDemo(); renderEnergyPurchaseState();
    } catch (error) {
      if (byId("energyReserveMessage")) byId("energyReserveMessage").textContent = error.message || "No se pudo aplicar la reserva.";
    } finally { renderEnergyPurchaseState(); }
  });
  // Acceso al perfil conectado temprano para que no dependa de inicializaciones posteriores.
  byId("profileButton")?.addEventListener("click",()=>{navigate("perfil");if(!serverReady&&window.IMPETU_API)void syncAuthenticatedAccount();});
  // Simulador local de trabajo: los valores no tienen valor monetario ni se envían al servidor.
  const workCatalog = {
    "Trabajo básico": {energy:10,reward:25,icon:"⌁",tasks:["Organizar archivos digitales","Revisar registros y datos","Clasificar inventario virtual"]},
    "Trabajo profesional": {energy:20,reward:55,icon:"⚒",tasks:["Preparar una campaña digital","Diseñar un catálogo comercial","Analizar resultados de ventas"]},
    "Trabajo experto": {energy:30,reward:90,icon:"♛",tasks:["Planificar expansión empresarial","Optimizar operaciones del imperio","Evaluar oportunidades de mercado"]}
  };
  const demoKey="impetu_work_demo_v1:" + (tg?.initDataUnsafe?.user?.id || "device");
  let demo={balance:500,energy:100,completed:[],history:[],xp:0,streak:0,bestStreak:0,bestScore:0,badges:[],lastWorkDate:"",dailyDate:"",dailyDone:false,empireOwned:{},empireLastClaim:Date.now()};
  try { const saved=JSON.parse(localStorage.getItem(demoKey)||"null"); if(saved && typeof saved.balance==="number" && typeof saved.energy==="number"){demo={...demo,...saved};} } catch(_){}
  let selectedJob=null, selectedTask=null, running=false, remaining=15, workInterval=null, targetTimeout=null, hits=0, gameErrors=0, gameStartedAt=0, gameCombo=0, gameBestCombo=0;
  const empireCatalog=[{"id":"foodcart","name":"Puesto gastronómico","price":180,"income":8},{"id":"delivery","name":"Mensajería express","price":250,"income":10},{"id":"cafe","name":"Cafetería urbana","price":300,"income":15},{"id":"garage","name":"Taller mecánico","price":450,"income":24},{"id":"studio","name":"Agencia digital","price":600,"income":32},{"id":"gym","name":"Gimnasio premium","price":800,"income":42},{"id":"fashion","name":"Marca de moda","price":1000,"income":55},{"id":"restaurant","name":"Restaurante de lujo","price":1300,"income":70},{"id":"realty","name":"Inmobiliaria","price":1700,"income":90},{"id":"tech","name":"Laboratorio tecnológico","price":2200,"income":115},{"id":"hotel","name":"Hotel boutique","price":2800,"income":145},{"id":"tower","name":"Torre corporativa","price":3500,"income":180}];
  if(!demo.empireOwned||typeof demo.empireOwned!=="object")demo.empireOwned={};
  if(!demo.empireOperations||typeof demo.empireOperations!=="object")demo.empireOperations={};
  if(!Number.isFinite(demo.empirePendingUS))demo.empirePendingUS=0;
  if(!Number.isFinite(demo.empireLastClaim))demo.empireLastClaim=Date.now();
  function empireTotals(){
    const owned=empireCatalog.filter(b=>(demo.empireOwned[b.id]||0)>0);
    const active=owned.filter(b=>demo.empireOperations?.[b.id]?.active);
    const income=active.reduce((sum,b)=>sum+b.income*(demo.empireOwned[b.id]||0),0);
    return {owned,active,income,pending:Number(demo.empirePendingUS||0)};
  }
  function renderEmpire(){
    if(!byId("businessGrid"))return;
    const totals=empireTotals();
    byId("empireBalance").textContent=String(demo.balance);
    byId("empireOwnedCount").textContent=totals.owned.length+" / "+empireCatalog.length;
    byId("empireIncome").textContent=totals.income+" US/h";
    byId("empirePending").textContent=totals.pending+" US";
    byId("empireCollectButton").disabled=totals.pending<1;
    renderEmpireExpansion(totals);
    empireCatalog.forEach(b=>{
      const level=demo.empireOwned[b.id]||0,card=byId("businessGrid").querySelector('[data-empire-card="'+b.id+'"]');
      if(!card)return;
      card.classList.toggle("owned",level>0);
      card.querySelector("[data-empire-state]").textContent=level>0?"PROPIEDAD · NIVEL "+level+" / 5":"DISPONIBLE PARA ADQUIRIR";
      const button=card.querySelector("[data-empire-action]");
      button.dataset.empireAction=level>0?(level>=5?"max":"upgrade"):"buy";
      button.textContent=level===0?"ADQUIRIR · "+b.price+" US":level>=5?"NIVEL MÁXIMO ✓":"MEJORAR · "+Math.round(b.price*(.55+level*.3))+" US";
      button.disabled=level>=5;
      let operation=card.querySelector("[data-empire-toggle]");
      if(!operation){
        operation=document.createElement("button");
        operation.type="button";
        operation.className="empire-operation-toggle";
        operation.dataset.empireToggle=b.id;
        button.insertAdjacentElement("afterend",operation);
      }
      let operationStatus=card.querySelector("[data-empire-operation-status]");
      if(!operationStatus){
        operationStatus=document.createElement("small");
        operationStatus.className="empire-operation-status";
        operationStatus.dataset.empireOperationStatus=b.id;
        operation.insertAdjacentElement("afterend",operationStatus);
      }
      const running=!!demo.empireOperations?.[b.id]?.active;
      operation.textContent=level===0?"BLOQUEADO · ADQUIERE EL NEGOCIO":running?"APAGAR OPERACIÓN":"ENCENDER · "+(15*level)+" ⚡/H";
      operation.disabled=level===0;
      operation.classList.toggle("is-running",running);
      operationStatus.textContent=level===0?"Primero debes adquirirlo.":running?"EN PRODUCCIÓN · "+(b.income*level)+" US/H":(demo.empireOperations?.[b.id]?.auto_paused?"PAUSADO POR FALTA DE ENERGÍA":"DETENIDO");
    });
    const energy=Math.max(0,Math.min(100,Number(demo.energy||0)));
    if(byId("empireEnergyValue"))byId("empireEnergyValue").textContent=energy+" / 100";
    if(byId("empireEnergyBar"))byId("empireEnergyBar").style.width=energy+"%";
    if(byId("empireActiveBusinesses"))byId("empireActiveBusinesses").textContent=totals.active.length?totals.active.length+" negocios en marcha · "+totals.income+" US por hora":"Ningún negocio está trabajando.";
    const productionNote=byId("empireNextProduction");
    if(productionNote){
      const dueOperations=totals.active.map(b=>{
        const raw=demo.empireOperations?.[b.id]?.last_processed_at;
        const parsed=raw?Date.parse(raw):Date.now();
        return {due:(Number.isFinite(parsed)?parsed:Date.now())+3600000,income:b.income*(demo.empireOwned[b.id]||0)};
      }).sort((a,b)=>a.due-b.due);
      if(!dueOperations.length) productionNote.textContent="Activa un negocio para iniciar su ciclo de producción.";
      else {
        const firstDue=dueOperations[0].due;
        const nextIncome=dueOperations.filter(item=>item.due-firstDue<=60000).reduce((sum,item)=>sum+item.income,0);
        const seconds=Math.max(0,Math.ceil((firstDue-Date.now())/1000));
        const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60),secs=seconds%60;
        const remaining=hours?hours+" h "+minutes+" min":minutes+" min "+secs+" s";
        productionNote.textContent=seconds===0
          ?"Producción lista para acreditarse. El sistema actualizará los ingresos automáticamente."
          :"Próxima acreditación estimada: +"+nextIncome+" US en "+remaining+". Los ingresos se acumulan al completar cada hora.";
      }
    }
  }

  const specialCatalog={sky:{name:"Torre del Horizonte",price:1800,energyPerHour:1},mall:{name:"Centro Comercial",price:1200,energyPerHour:1},airport:{name:"Aeropuerto Ímpetu",price:3000,energyPerHour:2},lab:{name:"Complejo Tecnológico",price:2500,energyPerHour:2}};
  if(!demo.specialOwned||typeof demo.specialOwned!=="object")demo.specialOwned={};
  if(!demo.empireMissions||typeof demo.empireMissions!=="object")demo.empireMissions={};
  function empireRankData(owned,income){
    const score=owned.length;
    if(score>=12)return {name:"LEYENDA EMPRESARIAL",progress:100,next:12};
    if(score>=8)return {name:"VISIONARIO",progress:((score-8)/4)*100,next:12};
    if(score>=5)return {name:"MAGNATE",progress:((score-5)/3)*100,next:8};
    if(score>=2)return {name:"CONSTRUCTOR",progress:((score-2)/3)*100,next:5};
    return {name:"EMPRENDEDOR",progress:(score/2)*100,next:2};
  }
  function renderEmpireExpansion(totals){
    const owned=totals.owned, rank=empireRankData(owned,totals.income);
    const value=owned.reduce((sum,b)=>sum+b.price*(demo.empireOwned[b.id]||0),0)+Object.keys(demo.specialOwned).filter(k=>demo.specialOwned[k]).reduce((sum,k)=>sum+specialCatalog[k].price,0);
    if(byId("empireValue"))byId("empireValue").textContent=(demo.balance+value).toLocaleString("es-ES")+" US";
    if(byId("empireCommandIncome"))byId("empireCommandIncome").textContent=totals.income+" US";
    if(byId("specialOwnedCount"))byId("specialOwnedCount").textContent=Object.values(demo.specialOwned).filter(Boolean).length+" / 4";
    if(byId("empireRank"))byId("empireRank").textContent=rank.name;
    if(byId("empireRankProgress"))byId("empireRankProgress").style.width=Math.min(100,rank.progress)+"%";
    if(byId("empireRankProgressText"))byId("empireRankProgressText").textContent=Math.floor(rank.progress)+"%";
    if(byId("cityProgressText"))byId("cityProgressText").textContent=owned.length+" / 12 empresas";
    if(byId("cityStage"))byId("cityStage").textContent=owned.length>=9?"ETAPA 04 · METRÓPOLI":owned.length>=5?"ETAPA 03 · EXPANSIÓN":owned.length>=2?"ETAPA 02 · CRECIMIENTO":"ETAPA 01 · FUNDACIÓN";
    document.querySelectorAll("[data-city-business]").forEach(btn=>{const has=(demo.empireOwned[btn.dataset.cityBusiness]||0)>0;btn.classList.toggle("is-owned",has);btn.classList.toggle("is-locked",!has);});
    Object.entries(specialCatalog).forEach(([id,b])=>{const ownedSpecial=!!demo.specialOwned[id],button=document.querySelector('[data-special-buy="'+id+'"]'),state=byId("specialState"+id[0].toUpperCase()+id.slice(1));if(button){button.disabled=ownedSpecial;button.textContent=ownedSpecial?"CONSTRUIDO ✓":"CONSTRUIR · "+b.price.toLocaleString("es-ES")+" US";}if(state)state.textContent=ownedSpecial?"CONSTRUCCIÓN COMPLETADA":"PROYECTO DISPONIBLE";});
    const specialEnergyPerHour=Object.entries(specialCatalog).reduce((sum,[id,b])=>sum+(demo.specialOwned[id]?b.energyPerHour:0),0);
    if(byId("specialEnergyBonusLabel"))byId("specialEnergyBonusLabel").textContent="BONO PASIVO DE MEGAPROYECTOS · +"+specialEnergyPerHour+" ⚡ / HORA · REGENERACIÓN BASE +12 ⚡ / HORA";
    if(byId("allianceStatus"))byId("allianceStatus").textContent="GESTIONADA DESDE COMUNIDAD";
    if(byId("allianceCreate")){byId("allianceCreate").disabled=false;byId("allianceCreate").textContent="GESTIONAR ALIANZAS";}
  }
  function handleEmpireAction(action,id){
    const b=empireCatalog.find(item=>item.id===id);if(!b)return;
    const level=demo.empireOwned[id]||0;
    const serverAction=action==="buy"?"business_buy":action==="upgrade"?"business_upgrade":null;
    if(!serverAction)return;
    runEconomyAction(serverAction,{id}).then(result=>{if(result){notify(serverAction==="business_buy"?"¡"+b.name+" adquirido!":"¡"+b.name+" mejorado!");renderDemo();}});
  }
  let serverReady=false, progressTimer=null, serverActionBusy=false;
  function saveDemo(){
    try{localStorage.setItem(demoKey,JSON.stringify(demo));}catch(_){}
    if(serverReady && window.IMPETU_API){clearTimeout(progressTimer);progressTimer=setTimeout(async()=>{try{await window.IMPETU_API("save_progress",{xp:demo.xp||0,streak:demo.streak||0,bestStreak:demo.bestStreak||0,bestScore:demo.bestScore||0,badges:demo.badges||[],completed:(demo.completed||[]).slice(-100),history:(demo.history||[]).slice(-100),lastWorkDate:demo.lastWorkDate||"",dailyDate:demo.dailyDate||"",dailyDone:!!demo.dailyDone,localAlliance:demo.localAlliance||null});}catch(error){console.warn("No se pudo guardar el progreso:",error);}},350);}
  }
  function applyServerState(data){if(!data)return;demo.balance=Number(data.balance_us??demo.balance);demo.energy=Number(data.energy??demo.energy);if(data.state_data&&typeof data.state_data==="object")Object.assign(demo,data.state_data);demo.marketListings=[];demo.empireOwned=data.state_data?.empireOwned||{};demo.specialOwned=data.state_data?.specialOwned||{};demo.empireMissions=data.state_data?.empireMissions||{};demo.expansionEventClaimed=!!data.state_data?.expansionEventClaimed;demo.empireLastClaim=data.state_data?.empireLastClaim?new Date(data.state_data.empireLastClaim).getTime():Date.now();demo.empireOperations=data.state_data?.empireOperations||{};demo.empirePendingUS=Number(data.state_data?.empirePendingUS||0);demo.marketInventory=data.state_data?.marketInventory||{};demo.marketRewards=data.state_data?.marketRewards||{};demo.marketStyle=data.state_data?.marketStyle||"imperial";demo.marketEvolvedItems=data.state_data?.marketEvolvedItems||[];demo.marketEvolvedItems.forEach(item=>{if(item&&item.id&&!marketCatalog.some(existing=>existing.id===item.id))marketCatalog.push(item);});if(Number.isFinite(Number(data.xp)))demo.xp=Number(data.xp);if(Number.isFinite(Number(data.streak)))demo.streak=Number(data.streak);if(Number.isFinite(Number(data.best_streak)))demo.bestStreak=Number(data.best_streak);if(Number.isFinite(Number(data.best_score)))demo.bestScore=Number(data.best_score);if(data.daily_date)demo.dailyDate=String(data.daily_date);if(typeof data.daily_done==="boolean")demo.dailyDone=data.daily_done;if(data.last_work_date)demo.lastWorkDate=String(data.last_work_date);if(data.state_data){demo.history=Array.isArray(data.state_data.history)?data.state_data.history:[];demo.completed=Array.isArray(data.state_data.completed)?data.state_data.completed:demo.history.slice();demo.badges=Array.isArray(data.state_data.badges)?data.state_data.badges:[];}try{localStorage.setItem(demoKey,JSON.stringify(demo));}catch(_){}renderDemo();renderProfile();}
  let profileData=null, profileBusy=false;
  function renderProfile(){
    const user=window.Telegram?.WebApp?.initDataUnsafe?.user||{};
    const set=(id,value)=>{const el=byId(id);if(el)el.textContent=String(value);};
    const fmt=value=>Number(value||0).toLocaleString("es-ES");
    if(user.id)set("telegramId",user.id);
    if(!serverReady||!profileData){
      set("profileSyncState","ESPERANDO DATOS DEL SERVIDOR");
      set("profileAccountStatus","Conectando cuenta de Telegram");
      return;
    }
    const xp=Number(profileData.xp||0),level=Math.floor(xp/100)+1,levelXp=xp%100;
    const rank=level>=20?"LEYENDA":level>=10?"MAGNATE":level>=5?"EMPRESARIO":level>=2?"EMPRENDEDOR":"ASPIRANTE";
    set("profileName",profileData.display_name||user.first_name||"Jugador");
    set("telegramId",profileData.telegram_id||user.id||"—");
    set("profileRank",rank+" · NIVEL "+level);
    set("profileLevelOrb",String(level).padStart(2,"0"));
    set("profileXpValue",fmt(levelXp)+" / 100 XP");
    const bar=byId("profileXpProgress");if(bar)bar.style.width=levelXp+"%";
    set("profileXpHint",(100-levelXp)+" XP para alcanzar el siguiente nivel");
    set("profileCapital",fmt(profileData.balance_us)+" US");
    set("profileXpTotal",fmt(xp)+" XP");
    set("profileReputation",fmt(profileData.best_score)+" PTS");
    set("profileBusinesses",fmt(profileData.business_count));
    set("profileWorkCount",fmt(profileData.work_count));
    set("profileMissionCount",fmt(profileData.mission_count));
    set("profileEnergy",fmt(profileData.energy)+" / 100");
    const recentTasks=Array.isArray(profileData.recent_tasks)?profileData.recent_tasks:[];
    const latestTask=profileData.last_work_task||recentTasks[recentTasks.length-1]?.task||"";
    set("profileLastTask",latestTask||"Completa tu primera jornada para registrar una tarea.");
    const historyRoot=byId("profileTaskHistory");
    if(historyRoot)historyRoot.innerHTML="<small>HISTORIAL RECIENTE</small>"+(recentTasks.length?recentTasks.slice().reverse().map(task=>'<article><b>'+escapeText(task.task||task.job||"Jornada completada")+'</b><span>'+escapeText(task.when||"Actividad registrada")+' · +'+Number(task.xp||0)+' XP</span></article>').join(""):"<p>Aún no hay tareas completadas. Tu primera jornada aparecerá aquí automáticamente.</p>");
    const lastDate=profileData.last_work_at?new Date(profileData.last_work_at).toLocaleDateString("es-ES"):profileData.last_work_date?new Date(profileData.last_work_date+"T12:00:00").toLocaleDateString("es-ES"):"SIN ACTIVIDAD";
    set("profileLastActivity",lastDate);
    set("profileCreatedAt",profileData.created_at?new Date(profileData.created_at).toLocaleDateString("es-ES"):"—");
    set("profileStreak",fmt(profileData.streak)+" días");
    set("profileBestStreak",fmt(profileData.best_streak)+" días");
    set("profileAccountStatus","Cuenta verificada · activa");
    set("profileSyncState","DATOS REALES · SINCRONIZADOS");
    set("profilePhase","TEMPORADA ACTUAL");
    const earned=(profileData.badges||[]).filter(b=>b.earned).length;
    set("profileBadgeCount",earned+" / "+(profileData.badges||[]).length);
    const badgesById=Object.fromEntries(badgeCatalog.map(b=>[b.id,b]));
    const root=byId("profileBadges");
    if(root)root.innerHTML=(profileData.badges||[]).map(b=>{
      const def=badgesById[b.id]||{icon:"✧",name:b.id};
      return '<div class="profile-badge '+(b.earned?"earned":"locked")+'"><span>'+def.icon+'</span><strong>'+def.name+'</strong><small>'+(b.earned?"DESBLOQUEADO":"PENDIENTE")+'</small></div>';
    }).join("");
  }
  async function refreshProfile(force=false, initialState=null){
    if(!serverReady||!window.IMPETU_API){renderProfile();return null;}
    if(profileBusy)return null;
    profileBusy=true;
    const button=byId("profileRefresh");if(button){button.disabled=true;button.textContent="ACTUALIZANDO…";}
    setProfileStatus("CONSULTANDO SERVIDOR…");
    try{
      const [state,summary]=await Promise.all([
        initialState ? Promise.resolve(initialState) : window.IMPETU_API("load"),
        window.IMPETU_API("profile_summary")
      ]);
      applyServerState(state);
      profileData=summary||null;
      renderProfile();
      return profileData;
    }catch(error){
      console.error("Ímpetu profile refresh:",error);
      setProfileStatus("NO SE PUDO ACTUALIZAR");
      notify(error.message||"No se pudo actualizar el perfil.");
      return null;
    }finally{
      profileBusy=false;
      if(button){button.disabled=false;button.textContent="↻ ACTUALIZAR";}
    }
  }
  function setProfileStatus(value){const el=byId("profileSyncState");if(el)el.textContent=value;}
  let empirePollBusy=false;
  setInterval(async()=>{
    if(!serverReady||serverActionBusy||empirePollBusy||document.visibilityState!=="visible"||!views.negocios||views.negocios.hidden)return;
    empirePollBusy=true;
    try{
      const state=await window.IMPETU_API("empire_status",{},requestId());
      applyServerState(state);
      if(profileData)profileData.energy=Number(state.energy??profileData.energy);
      if(views.perfil&&!views.perfil.hidden)renderProfile();
    }catch(error){console.warn("No se pudo actualizar la energía y producción del imperio:",error);}
    finally{empirePollBusy=false;}
  },60000);
  async function runEconomyAction(action,payload={}){if(!serverReady||!window.IMPETU_API){notify("Verifica tu cuenta de Telegram para usar la billetera.");return null;}if(serverActionBusy){notify("Espera a que termine la operación anterior.");return null;}serverActionBusy=true;try{const data=await window.IMPETU_API(action,payload,requestId());applyServerState(data);saveDemo();renderProfile();if(views.perfil&&!views.perfil.hidden)refreshProfile(true);return data;}catch(error){notify(error.message||"No se pudo completar la operación.");return null;}finally{serverActionBusy=false;}}
  let accountSyncPromise=null;
  async function syncAuthenticatedAccount(){
    if(!window.IMPETU_API)return false;
    if(accountSyncPromise)return accountSyncPromise;
    accountSyncPromise=(async()=>{
      let data=null,lastError=null;
      for(let attempt=0;attempt<3;attempt++){
        try{data=await window.IMPETU_API("load");lastError=null;break;}
        catch(error){lastError=error;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));}
      }
      if(lastError||!data){
        serverReady=false;
        console.error("Ímpetu wallet sync:",lastError);
        notify("No se pudo sincronizar la cuenta. Toca Perfil para reintentar.");
        return false;
      }
      serverReady=true;
      applyServerState(data);
      try{
        const empire=await window.IMPETU_API("empire_status",{},requestId());
        applyServerState(empire);
      }catch(error){console.warn("No se pudo actualizar el estado del imperio:",error);}
      renderDemo();
      renderProfile();
      await refreshEnergyPurchaseState();
      if(views.comunidad&&!views.comunidad.hidden)loadCommunity();
      if(views.perfil&&!views.perfil.hidden)void refreshProfile(true,data);
      notify("Cuenta de Telegram y progreso sincronizados.");
      return true;
    })().finally(()=>{accountSyncPromise=null;});
    return accountSyncPromise;
  }
  window.addEventListener("impetu:account-ready",()=>{void syncAuthenticatedAccount();});
  // MERCADO ÍMPETU · catálogo, colección, evolución y comercio conectado.
  const rarityOrder=["COMÚN","POCO COMÚN","RARO","ÉPICO","LEGENDARIO","MÍTICO","ÚNICO"];
  const rarityClass={"COMÚN":"common","POCO COMÚN":"uncommon","RARO":"rare","ÉPICO":"epic","LEGENDARIO":"legendary","MÍTICO":"mythic","ÚNICO":"unique"};
  const marketCatalog=[
    ["crown","Corona del Fundador","EMBLEMAS","♛","LEGENDARIO",320],["crystal","Cristal de Energía","CRISTALES","◈","ÉPICO",180],["emblem","Emblema Ímpetu","EMBLEMAS","⬡","RARO",95],["token","Ficha de Coleccionista","COLECCIONABLES","✧","COMÚN",45],
    ["crown_silver","Corona de Plata","EMBLEMAS","♕","POCO COMÚN",75],["crown_gold","Corona Solar","EMBLEMAS","♛","MÍTICO",1250],["crest","Escudo Imperial","EMBLEMAS","⚜","ÉPICO",260],["sigil","Sello del Fundador","EMBLEMAS","✥","RARO",110],["banner","Estandarte Ímpetu","EMBLEMAS","⚑","POCO COMÚN",80],["crest_unique","Insignia Primera Era","EMBLEMAS","✹","ÚNICO",5000],
    ["crystal_blue","Cristal Boreal","CRISTALES","💎","RARO",140],["crystal_red","Cristal Carmesí","CRISTALES","♦","ÉPICO",220],["crystal_violet","Cristal Violeta","CRISTALES","◆","LEGENDARIO",480],["crystal_sun","Núcleo Solar","CRISTALES","☼","MÍTICO",1400],["crystal_moon","Fragmento Lunar","CRISTALES","☾","POCO COMÚN",70],["crystal_void","Cristal del Vacío","CRISTALES","✦","ÚNICO",6500],["prism","Prisma Ímpetu","CRISTALES","◇","COMÚN",40],["shard","Fragmento Antiguo","CRISTALES","⬖","RARO",125],
    ["trophy_bronze","Trofeo de Bronce","TROFEOS","🏆","POCO COMÚN",90],["trophy_silver","Trofeo de Plata","TROFEOS","🏆","RARO",160],["trophy_gold","Trofeo de Oro","TROFEOS","🏆","ÉPICO",300],["trophy_champion","Copa del Campeón","TROFEOS","♜","LEGENDARIO",650],["medal_courage","Medalla al Valor","MEDALLAS","✪","COMÚN",50],["medal_master","Medalla Maestro","MEDALLAS","✪","ÉPICO",280],["medal_legend","Medalla Leyenda","MEDALLAS","✪","MÍTICO",1350],["medal_unique","Medalla Fundador Único","MEDALLAS","✪","ÚNICO",7200],
    ["car_sport","Deportivo Ímpetu","VEHÍCULOS","🏎","ÉPICO",420],["car_lux","Sedán Imperial","VEHÍCULOS","🚘","LEGENDARIO",780],["bike","Moto Vértigo","VEHÍCULOS","🏍","RARO",190],["hover","Hovercar Neo","VEHÍCULOS","✈","MÍTICO",1600],["jet","Jet Ejecutivo","VEHÍCULOS","🛩","ÚNICO",8500],["drone","Dron Explorador","VEHÍCULOS","🚁","POCO COMÚN",95],
    ["ring_silver","Anillo Argenta","JOYAS","💍","POCO COMÚN",100],["ring_gold","Anillo Solar","JOYAS","💍","ÉPICO",330],["necklace","Collar de Zafiro","JOYAS","📿","RARO",210],["watch","Reloj del Magnate","JOYAS","⌚","LEGENDARIO",690],["crown_jewel","Joya de la Corona","JOYAS","💠","MÍTICO",1750],["bracelet","Brazalete Ímpetu","JOYAS","◉","COMÚN",55],
    ["orb","Orbe de Poder","ARTEFACTOS","🔮","RARO",175],["totem","Tótem del Imperio","ARTEFACTOS","♜","ÉPICO",360],["relic","Reliquia Antigua","ARTEFACTOS","⚱","LEGENDARIO",720],["star","Estrella Celestial","ARTEFACTOS","🌟","MÍTICO",1900],["artifact_one","Artefacto de la Primera Era","ARTEFACTOS","✺","ÚNICO",9000],["compass","Brújula del Explorador","ARTEFACTOS","✥","POCO COMÚN",115]
  ].map(([id,name,category,icon,rarity,price])=>({id,name,category,icon,rarity,price}));
  if(!demo.marketInventory||typeof demo.marketInventory!=="object")demo.marketInventory={};
  // Las publicaciones entre jugadores nunca se leen desde localStorage: solo desde Supabase.
  demo.marketListings=[];
  if(!demo.marketEvolvedItems||!Array.isArray(demo.marketEvolvedItems))demo.marketEvolvedItems=[];
  demo.marketEvolvedItems.forEach(x=>{if(x&&x.id&&!marketCatalog.some(y=>y.id===x.id))marketCatalog.push(x);});
  if(!demo.marketHistory||!Array.isArray(demo.marketHistory))demo.marketHistory=[];
  if(!demo.marketRewards||typeof demo.marketRewards!=="object")demo.marketRewards={};
  let marketFilter="TODOS",marketTab="tienda",marketVisibleCount=12;
  const MARKET_PAGE_SIZE=12;
  const marketRoot=()=>byId("marketMount");
  const marketItem=id=>marketCatalog.find(x=>x.id===id);
  function marketCount(){return Object.values(demo.marketInventory).reduce((s,n)=>s+Math.max(0,Number(n)||0),0);}
  function marketEsc(s){return escapeText(s);}
  function marketReward(key,amount,label){
    if(demo.marketRewards[key])return 0;
    demo.marketRewards[key]=true;
    demo.marketHistory.push({type:"RECOMPENSA SIMULADA",item:label,amount:0,date:new Date().toLocaleString("es-ES")});
    return 0;
  }
  function marketRender(){
    const root=marketRoot();if(!root)return;
    const owned=marketCount(),active=demo.marketListings.filter(x=>x.status==="ACTIVA");
    const items=marketCatalog.filter(x=>(marketFilter==="TODOS"||x.category===marketFilter)&&(marketTab!=="coleccion"||(demo.marketInventory[x.id]||0)>0));
    const categories=["TODOS",...new Set(marketCatalog.map(x=>x.category))];
    const itemCards=items.map(x=>{const qty=Number(demo.marketInventory[x.id])||0;return '<article class="mk-item mk-r-'+rarityClass[x.rarity]+'"><div class="mk-item-art"><span>'+x.icon+'</span><small>'+x.category+'</small><b>'+x.rarity+'</b></div><div class="mk-item-copy"><h4>'+x.name+'</h4><p>'+x.rarity+' · '+x.category+'</p><div class="mk-item-foot"><strong>'+x.price.toLocaleString("es-ES")+' US</strong><button data-mk-buy="'+x.id+'" '+(qty>=99?'disabled':'')+'>'+(qty>0?'COMPRAR OTRA · ×'+qty:'ADQUIRIR')+'</button></div>'+(qty?'<small class="mk-owned">EN TU INVENTARIO · ×'+qty+'</small>':'')+'</div></article>';}).join("");
    const inventory=marketCatalog.filter(x=>(Number(demo.marketInventory[x.id])||0)>0).map(x=>'<div class="mk-inventory-row"><span class="mk-mini-icon">'+x.icon+'</span><div><b>'+x.name+'</b><small>'+x.rarity+' · '+x.category+'</small></div><strong>×'+demo.marketInventory[x.id]+'</strong><button data-mk-list="'+x.id+'">PUBLICAR</button></div>').join("");
    const listings=active.map(x=>{const item=marketItem(x.itemId);return item?'<div class="mk-listing"><span>'+item.icon+'</span><div><b>'+item.name+'</b><small>Precio '+x.price+' US · Comisión 5% · '+x.date+'</small></div><strong>'+x.price+' US</strong><button data-mk-sell="'+x.id+'">VER COMUNIDAD</button><button data-mk-cancel="'+x.id+'">RETIRAR</button></div>':'';}).join("");
    const history=demo.marketHistory.slice(-8).reverse().map(x=>'<div class="mk-history-row"><span>'+marketEsc(x.type)+'</span><b>'+marketEsc(x.item)+'</b><small>'+marketEsc(x.date)+'</small><strong>'+(x.amount>0?'+'+x.amount:'')+' US</strong></div>').join("");
    const evo=rarityOrder.slice(0,6).map((r,i)=>'<div class="mk-evo-step"><span class="mk-rarity mk-r-'+rarityClass[r]+'">'+r+'</span><b>3 artículos</b><span>→</span><span class="mk-rarity mk-r-'+rarityClass[rarityOrder[i+1]]+'">'+rarityOrder[i+1]+'</span></div>').join("");
    root.innerHTML='<div class="mk-dashboard"><div><small>CAPITAL DISPONIBLE</small><strong>'+demo.balance.toLocaleString("es-ES")+' <em>US</em></strong></div><div><small>ARTÍCULOS</small><strong>'+owned+' / '+marketCatalog.length+'</strong></div><div><small>PUBLICACIONES ACTIVAS</small><strong>'+active.length+'</strong></div></div>'+
    '<div class="mk-hero"><div><span>✦ MERCADO ÍMPETU · SERIE 01</span><h3>Construye una<br><b>colección legendaria.</b></h3><p>50 artículos de siete rarezas. Colecciona, combina y comercia en el universo Ímpetu.</p><small>3 ARTÍCULOS DEL NIVEL INFERIOR → 1 DEL SIGUIENTE</small></div><div class="mk-hero-gem">♛</div></div>'+
    '<div class="mk-tabs"><button data-mk-tab="tienda" class="'+(marketTab==="tienda"?'active':'')+'">TIENDA</button><button data-mk-tab="coleccion" class="'+(marketTab==="coleccion"?'active':'')+'">MI COLECCIÓN</button><button data-mk-tab="comercio" class="'+(marketTab==="comercio"?'active':'')+'">COMERCIO</button><button data-mk-tab="academia" class="'+(marketTab==="academia"?'active':'')+'">ACADEMIA</button></div>'+
    (marketTab==="tienda"||marketTab==="coleccion"?'<div class="mk-section-head"><div><small>CATÁLOGO ÍMPETU</small><h3>'+(marketTab==="tienda"?'Vitrina exclusiva':'Tus artículos')+'</h3></div><span>'+items.length+' RESULTADOS</span></div><div class="mk-filters">'+categories.map(x=>'<button data-mk-filter="'+x+'" class="'+(marketFilter===x?'active':'')+'">'+x+'</button>').join("")+'</div><div class="mk-grid">'+(itemCards||'<p class="mk-empty">No hay artículos en esta categoría todavía.</p>')+'</div>':
    marketTab==="comercio"?'<div class="mk-section-head"><div><small>INTERCAMBIO · MERCADO GLOBAL</small><h3>Centro de comercio</h3></div><span>COMISIÓN 5%</span></div><p class="mk-note">Publica una pieza de tu colección desde Comunidad. Las publicaciones y las ventas se registran en el servidor y son visibles para otros jugadores.</p><div class="mk-trade-grid"><section class="mk-panel"><h4>Tu inventario · '+owned+' piezas</h4>'+(inventory||'<p class="mk-empty">Compra artículos primero para poder publicarlos.</p>')+'</section><section class="mk-panel"><h4>Tus publicaciones · '+active.length+'</h4>'+(listings||'<p class="mk-empty">No tienes publicaciones activas.</p>')+'</section></div><div class="mk-panel"><h4>Historial reciente</h4>'+(history||'<p class="mk-empty">Aún no hay movimientos.</p>')+'</div><p class="mk-note">Comisión prevista: 5% por venta. Ejemplo: venta por 500 US → comisión 25 US → vendedor recibe 475 US. Las ventas entre cuentas reales requieren backend, cuentas verificadas y controles antifraude.</p>':
    '<div class="mk-academy"><div class="mk-section-head"><div><small>APRENDE A COMERCIAR</small><h3>Academia del Mercado</h3></div><span>GUÍA 01</span></div><p>Conoce las reglas antes de invertir tus US del juego.</p><div class="mk-academy-grid">'+rarityOrder.map((r,i)=>'<article class="mk-rarity-card mk-r-'+rarityClass[r]+'"><span>✦</span><b>'+r+'</b><small>'+(["Piezas iniciales y frecuentes.","Apariciones menos comunes.","Piezas de colección especiales.","Artículos de alto valor.","Coleccionables destacados.","Piezas extremadamente escasas.","Ediciones singulares; no se fabrican."][i])+'</small></article>').join("")+'</div><section class="mk-panel"><h4>Evolución de artículos</h4><p>Combina tres unidades del mismo artículo y rareza para intentar crear una pieza del siguiente nivel. La demostración usa una receta fija: no hay azar ni pérdida adicional.</p>'+evo+'<p class="mk-note">La rareza ÚNICO no se puede fabricar. Los artículos ÚNICOS solo se obtendrán mediante ediciones especiales administradas en futuras temporadas.</p><button data-mk-tab="evolucion">ABRIR TALLER DE EVOLUCIÓN</button></section><section class="mk-panel"><h4>Compra, venta y protección</h4><ul><li>Revisa nombre, rareza y precio antes de comprar.</li><li>Una publicación bloquea temporalmente esa unidad.</li><li>Puedes retirar una publicación que siga activa.</li><li>La comisión prevista para ventas entre jugadores es del 5%.</li><li>No se permiten cuentas propias, operaciones falsas ni premios duplicados.</li></ul></section></div>'+
    (marketTab==="evolucion"?'<div class="mk-section-head"><div><small>TALLER DE EVOLUCIÓN</small><h3>Fusiona tu colección</h3></div><span>3 → 1</span></div><div class="mk-evolution-grid">'+marketCatalog.filter(x=>x.rarity!=="ÚNICO").map(x=>{const next=rarityOrder[rarityOrder.indexOf(x.rarity)+1];const qty=Number(demo.marketInventory[x.id])||0;return '<div class="mk-evolution-row"><span>'+x.icon+'</span><div><b>'+x.name+'</b><small>'+x.rarity+' → '+next+'</small></div><strong>×'+qty+'</strong><button data-mk-evolve="'+x.id+'" '+(qty<3?'disabled':'')+'>EVOLUCIONAR</button></div>';}).join("")+'</div><p class="mk-note">La evolución consume tres unidades idénticas y entrega una pieza de la rareza siguiente. No aplica a artículos ÚNICOS.</p>':'') );

  function marketExtrasHtml(){
    const ownedIds=["crown","crystal","trophy_gold"];
    const owned=ownedIds.filter(id=>(demo.marketInventory[id]||0)>0).length;
    const complete=owned===ownedIds.length;
    const claimed=!!demo.marketRewards.founderSet;
    const sold=demo.marketListings.filter(x=>x.status==="VENDIDA").length;
    const styles=[["imperial","IMPERIAL","♛",120],["neon","NEÓN","✦",160],["celestial","CELESTIAL","☼",220]];
    const style=demo.marketStyle||"imperial";
    const styleCards=styles.map(x=>'<button class="mk-style-card '+(style===x[0]?'is-selected':'')+'" data-mk-style="'+x[0]+'"><span>'+x[2]+'</span><b>'+x[1]+'</b><small>'+(style===x[0]?'ACTIVO':x[3]+' US')+'</small></button>').join("");
    return '<section class="mk-panel mk-feature-panel"><div class="mk-section-head"><div><small>EDICIÓN DESTACADA</small><h3>Artículo legendario de la semana</h3></div><span>SELECCIÓN ÍMPETU</span></div><div class="mk-weekly"><span>♛</span><div><b>Corona del Fundador</b><small>LEGENDARIO · PIEZA EMBLEMÁTICA</small><p>Una pieza destacada para elevar tu colección.</p></div><strong>320 US</strong><button data-mk-buy="crown" '+((demo.marketInventory.crown||0)>0?'disabled':'')+'>' + ((demo.marketInventory.crown||0)>0?'EN COLECCIÓN':'ADQUIRIR') + '</button></div></section>'+

    '<section class="mk-panel mk-feature-panel"><div class="mk-section-head"><div><small>DESAFÍO DE COLECCIÓN</small><h3>Tríada de los Fundadores</h3></div><span>'+owned+'/3</span></div><p>Reúne la Corona del Fundador, el Cristal de Energía y el Trofeo de Oro.</p><div class="mk-collection-track"><i style="width:'+(owned/3*100)+'%"></i></div><div class="mk-collection-items">'+ownedIds.map((id,i)=>{const item=marketItem(id);const has=(demo.marketInventory[id]||0)>0;return '<span class="'+(has?'is-owned':'')+'">'+(has?'✓':'◇')+' '+item.name+'</span>';}).join("")+'</div><button data-mk-collection '+(!complete||claimed?'disabled':'')+'>'+(claimed?'RECOMPENSA RECLAMADA':complete?'RECLAMAR +150 US':'COMPLETA LA COLECCIÓN')+'</button><small class="mk-odds">Recompensa única: +150 US. El saldo elegible podrá convertirse a USDT cuando la conversión esté habilitada y se cumplan sus reglas.</small></section>'+
    '<section class="mk-panel mk-feature-panel"><div class="mk-section-head"><div><small>IDENTIDAD DE JUGADOR</small><h3>Personaliza tu vitrina</h3></div><span>ASPECTO LOCAL</span></div><p>Elige un estilo visual para tu espacio de colección.</p><div class="mk-style-grid">'+styleCards+'</div></section>'+
    '<section class="mk-panel mk-feature-panel"><div class="mk-section-head"><div><small>CLASIFICACIÓN MULTIJUGADOR</small><h3>Ranking global de jugadores</h3></div><span>SERVIDOR EN VIVO</span></div><div id="marketLeaderboardRows" class="social-table"><p class="social-empty">Conectando con la clasificación global…</p></div><p class="mk-odds">Puntuaciones y posiciones consultadas desde las cuentas registradas en el servidor de ÍMPETU US. Se actualizan al abrir Mercado.</p></section>';
  }
    if(marketTab==="tienda")root.insertAdjacentHTML("beforeend",marketExtrasHtml());
    root.querySelectorAll("[data-mk-tab]").forEach(b=>b.addEventListener("click",()=>{marketTab=b.dataset.mkTab;marketRender();if(marketTab==="evolucion"){const workshop=root.querySelector(".mk-evolution-grid");if(workshop && !tg)workshop.scrollIntoView({behavior:"auto",block:"start"});}}));
    root.querySelectorAll("[data-mk-filter]").forEach(b=>b.addEventListener("click",()=>{marketFilter=b.dataset.mkFilter;marketRender();}));
    root.querySelectorAll("[data-mk-buy]").forEach(b=>b.addEventListener("click",async()=>{const item=marketItem(b.dataset.mkBuy);if(!item)return;const result=await runEconomyAction("market_buy",{id:item.id});if(result){marketRender();notify(item.name+" comprado y guardado en tu cuenta.");}}));
    root.querySelectorAll("[data-mk-list]").forEach(b=>b.addEventListener("click",()=>navigate("comunidad")));
    root.querySelectorAll("[data-mk-sell]").forEach(b=>b.addEventListener("click",()=>navigate("comunidad")));
    root.querySelectorAll("[data-mk-cancel]").forEach(b=>b.addEventListener("click",()=>navigate("comunidad")));

    root.querySelectorAll("[data-mk-collection]").forEach(b=>b.addEventListener("click",async()=>{const result=await runEconomyAction("market_collection_claim");if(result){marketRender();notify("¡Colección completada! +"+result.amount+" US acreditados.");}}));
    root.querySelectorAll("[data-mk-style]").forEach(b=>b.addEventListener("click",()=>{
      const cost={imperial:120,neon:160,celestial:220}[b.dataset.mkStyle];if(!cost)return;
      if(demo.marketStyle===b.dataset.mkStyle)return notify("Ese estilo ya está activo.");
      runEconomyAction("market_style_buy",{id:b.dataset.mkStyle}).then(result=>{if(result){marketRender();notify("Estilo de vitrina adquirido.");}});return;
    }));
    root.querySelectorAll("[data-mk-evolve]").forEach(b=>b.addEventListener("click",async()=>{const item=marketItem(b.dataset.mkEvolve);if(!item)return;const result=await runEconomyAction("market_evolve",{id:item.id});if(result){const evolved=marketItem(result.market_item_id);marketRender();notify("¡Evolución completada! Has creado "+(evolved?.name||"un nuevo artículo")+".");}}));
  }
  async function loadMarketLeaderboard(){
    const root=byId("marketLeaderboardRows");
    if(!root)return;
    if(!serverReady||!window.IMPETU_API){
      root.innerHTML='<p class="social-empty">Abre ÍMPETU US desde Telegram para consultar la clasificación global.</p>';
      return;
    }
    root.innerHTML='<p class="social-empty">Actualizando clasificación del servidor…</p>';
    const data=await socialAction("leaderboard");
    if(!data){root.innerHTML='<p class="social-empty">No se pudo consultar la clasificación. Intenta actualizar.</p>';return;}
    const rows=(data.rows||[]).slice(0,5);
    root.innerHTML=rows.length
      ? '<div class="social-table-head"><span>#</span><span>JUGADOR</span><span>XP</span><span>NIVEL</span></div>'+rows.map(row=>'<div class="social-table-row"><b>'+Number(row.rank)+'</b><span>'+socialEscape(row.player_name)+'</span><strong>'+Number(row.xp).toLocaleString("es-ES")+'</strong><span>LVL '+Number(row.level)+'</span></div>').join("")
      : '<p class="social-empty">Aún no hay jugadores registrados en la clasificación.</p>';
  }
  function renderMarket(){marketRender();void loadMarketLeaderboard();}
  function renderDemo(){
    syncDaily();
    if(byId("balance")) byId("balance").textContent=String(demo.balance);
    if(byId("workEnergyValue")) byId("workEnergyValue").textContent=String(demo.energy);
    if(byId("energyCurrent"))byId("energyCurrent").textContent=String(demo.energy);
    if(byId("energyLabel"))byId("energyLabel").textContent=demo.energy+" / 100";
    if(byId("energyBar"))byId("energyBar").style.width=Math.max(0,Math.min(100,Number(demo.energy||0)))+"%";
    if(byId("workCompletedCount")) byId("workCompletedCount").textContent=demo.completed.length+" COMPLETADAS";
    const level=Math.floor((demo.xp||0)/100)+1, levelXp=(demo.xp||0)%100, rank=level>=20?"LEYENDA":level>=10?"MAGNATE":level>=5?"EMPRESARIO":level>=2?"EMPRENDEDOR":"ASPIRANTE";
    if(byId("homePlayerRank"))byId("homePlayerRank").textContent=rank+" · NIVEL "+level;
    if(byId("homeLevelPill"))byId("homeLevelPill").textContent="LVL "+String(level).padStart(2,"0");
    if(byId("homeXpProgress"))byId("homeXpProgress").style.width=levelXp+"%";
    if(byId("homeXpValue"))byId("homeXpValue").textContent=levelXp+" / 100 XP";
    if(byId("homeXpNext"))byId("homeXpNext").textContent=(100-levelXp)+" XP para el próximo nivel";
    if(byId("workLevelValue"))byId("workLevelValue").textContent="NIVEL "+level+" · "+rank;
    if(byId("workBestScore"))byId("workBestScore").textContent="RÉCORD "+(demo.bestScore||0)+" PTS";
    if(byId("workXpValue"))byId("workXpValue").textContent=(demo.xp||0)+" XP";
    if(byId("workXpProgress"))byId("workXpProgress").style.width=levelXp+"%";
    if(byId("workXpNext"))byId("workXpNext").textContent=levelXp+"/100 XP PARA EL SIGUIENTE NIVEL";
    if(byId("workStreakValue"))byId("workStreakValue").textContent=(demo.streak||0)+" 🔥";
    if(byId("workBestStreak"))byId("workBestStreak").textContent="RÉCORD "+(demo.bestStreak||0);
    const daily=getDailyTask();
    if(byId("dailyWorkTask"))byId("dailyWorkTask").textContent=daily;
    if(byId("dailyWorkStatus"))byId("dailyWorkStatus").textContent=demo.dailyDone?"DESAFÍO COMPLETADO · +25 XP":"COMPLETA ESTA ACTIVIDAD PARA GANAR +25 XP";
    if(byId("dailyWorkButton")){byId("dailyWorkButton").disabled=!!demo.dailyDone;byId("dailyWorkButton").textContent=demo.dailyDone?"COMPLETADO ✓":"JUGAR DESAFÍO ↗";}
    if(byId("workBadges"))byId("workBadges").innerHTML=badgeCatalog.map(b=>'<span class="work-badge '+((demo.badges||[]).includes(b.id)?"earned":"")+'"><b>'+b.icon+'</b><small>'+b.name+'</small></span>').join("");
    if(byId("workTestLogBody")) byId("workTestLogBody").innerHTML=demo.history.length?demo.history.slice().reverse().slice(0,6).map(x=>'<div class="work-log-entry"><span>✓</span><div><strong>'+escapeText(x.task)+'</strong><small>'+escapeText(x.job)+' · '+escapeText(x.when)+' · '+(x.accuracy??"—")+'% precisión · '+(x.elapsed??"—")+' s · +'+(x.xp??0)+' XP</small></div><b>+'+x.reward+' US</b></div>').join(""):"Aún no has completado ninguna jornada.";
    document.querySelectorAll(".work-card").forEach(card=>{const button=card.querySelector("[data-work]");if(button)button.disabled=running;});
    const start=byId("startWorkButton"); if(start){start.disabled=running||!selectedTask||!selectedJob||demo.energy<workCatalog[selectedJob].energy;start.textContent=running?"RETO EN CURSO…":(!selectedTask?"ELIGE UNA ACTIVIDAD":(demo.energy<workCatalog[selectedJob].energy?"ENERGÍA INSUFICIENTE":"INICIAR MINIJUEGO ↗"));}
    if(byId("workTimer")) byId("workTimer").textContent=running?remaining+" s":(gameTimers[gameMode]||20)+" s";
    if(byId("arcadeEnergy")) byId("arcadeEnergy").textContent=selectedJob?workCatalog[selectedJob].energy:"—";
    if(byId("arcadeReward")) byId("arcadeReward").textContent=selectedJob?"+"+workCatalog[selectedJob].reward+" US":"—";
    // El Imperio se dibuja solo cuando su panel está visible; evita trabajo DOM al iniciar.
    if(views.negocios && !views.negocios.hidden) renderEmpire();
    if (typeof renderEnergyPurchaseState === "function") renderEnergyPurchaseState();
  }

  // Comunidad multijugador: todas las operaciones sociales usan la API autenticada del servidor.
  let communityData=null, communityBusy=false, communityLoadPromise=null, leaderboardBusy=false;
  const socialEscape=value=>escapeText(value??"");
  async function socialAction(action,payload={}) {
    if(!serverReady||!window.IMPETU_API){notify("Abre Ímpetu US desde Telegram para conectar tu cuenta.");return null;}
    if(communityBusy){notify("Espera a que termine la operación.");return null;}
    communityBusy=true;
    try{return await window.IMPETU_API(action,payload,requestId());}
    catch(error){notify(error.message||"No se pudo completar la operación.");return null;}
    finally{communityBusy=false;}
  }
  function renderCommunity(data) {
    communityData=data||communityData||{};
    const code=byId("referralCode");if(code)code.textContent=communityData.referral_code||"—";
    const stats=byId("referralStats");if(stats)stats.textContent=(communityData.referral_count||0)+" invitados · "+(communityData.qualified_referrals||0)+" cualificados";
    const alliance=byId("allianceSummary"),a=communityData.alliance;
    if(alliance){alliance.textContent=a&&a.id?"ALIANZA: "+a.name+" · "+a.members+" miembros · INVITACIÓN "+a.invite_code:"Todavía no perteneces a una alianza.";} const empireAlliance=byId("allianceStatus");if(empireAlliance)empireAlliance.textContent=a&&a.id?a.name+" · "+a.members+" MIEMBROS":"SIN ALIANZA";
    if(byId("leaveAlliance"))byId("leaveAlliance").hidden=!(a&&a.id&&a.role!=="leader");
    if(byId("disbandAlliance"))byId("disbandAlliance").hidden=!(a&&a.id&&a.role==="leader");
    const select=byId("marketItemSelect");
    if(select){
      const current=select.value,inv=demo.marketInventory||{};
      select.innerHTML='<option value="">Selecciona un artículo de tu colección</option>'+marketCatalog.filter(item=>(Number(inv[item.id])||0)>0).map(item=>'<option value="'+socialEscape(item.id)+'">'+socialEscape(item.name)+' · disponibles ×'+Number(inv[item.id])+'</option>').join("");
      if([...select.options].some(o=>o.value===current))select.value=current;
    }
    const listingHtml=(communityData.market_listings||[]).map(l=>{
      const item=marketItem(l.item_id),name=item?.name||l.item_id,icon=item?.icon||"◇";
      return '<div class="social-listing"><span>'+icon+'</span><div><b>'+socialEscape(name)+'</b><small>Vendedor · '+socialEscape(l.seller_player_id.slice(0,8))+'…</small></div><strong>'+Number(l.price_us).toLocaleString("es-ES")+' US</strong><button data-social-buy="'+l.id+'">COMPRAR</button></div>';
    }).join("");
    const myHtml=(communityData.my_listings||[]).map(l=>{
      const item=marketItem(l.item_id);
      return '<div class="social-listing"><span>'+(item?.icon||"◇")+'</span><div><b>'+socialEscape(item?.name||l.item_id)+'</b><small>Reservado · '+new Date(l.created_at).toLocaleDateString("es-ES")+'</small></div><strong>'+Number(l.price_us).toLocaleString("es-ES")+' US</strong><button data-social-cancel="'+l.id+'">RETIRAR</button></div>';
    }).join("");
    if(byId("globalMarketListings"))byId("globalMarketListings").innerHTML=listingHtml||'<p class="social-empty">No hay publicaciones disponibles.</p>';
    if(byId("myMarketListings"))byId("myMarketListings").innerHTML=myHtml||'<p class="social-empty">No tienes publicaciones activas.</p>';
    document.querySelectorAll("[data-social-buy]").forEach(button=>button.addEventListener("click",async()=>{
      const result=await socialAction("market_buy_listing",{listing_id:button.dataset.socialBuy});
      if(result){const state=await window.IMPETU_API("load");applyServerState(state);await loadCommunity();notify("Compra completada. Artículo añadido a tu inventario.");}
    }));
    document.querySelectorAll("[data-social-cancel]").forEach(button=>button.addEventListener("click",async()=>{
      const result=await socialAction("market_cancel",{listing_id:button.dataset.socialCancel});
      if(result){const state=await window.IMPETU_API("load");applyServerState(state);await loadCommunity();notify("Publicación retirada y artículo devuelto.");}
    }));
  }
  async function loadLeaderboard(){
    if(leaderboardBusy)return;
    leaderboardBusy=true;
    const root=byId("leaderboardRows");if(root)root.innerHTML="<p>Actualizando clasificación…</p>";
    try{
      const data=await socialAction("leaderboard");
      if(!data||!root)return;
      const rows=data.rows||[];
      root.innerHTML=rows.length?'<div class="social-table-head"><span>#</span><span>JUGADOR</span><span>XP</span><span>NIVEL</span></div>'+rows.map(row=>'<div class="social-table-row"><b>'+row.rank+'</b><span>'+socialEscape(row.player_name)+'</span><strong>'+Number(row.xp).toLocaleString("es-ES")+'</strong><span>LVL '+row.level+'</span></div>').join(""):'<p class="social-empty">Aún no hay jugadores en la clasificación.</p>';
    }finally{leaderboardBusy=false;}
  }
  async function loadCommunity(){
    if(!serverReady||!window.IMPETU_API){notify("Esperando la verificación de Telegram.");return;}
    if(communityLoadPromise)return communityLoadPromise;
    communityLoadPromise=(async()=>{
      const data=await socialAction("social_dashboard");
      if(data)renderCommunity(data);
      await loadLeaderboard();
      return data;
    })();
    try{return await communityLoadPromise;}
    finally{communityLoadPromise=null;}
  }
  byId("copyReferralCode")?.addEventListener("click",()=>{
    const code=communityData?.referral_code;if(!code)return;
    const text="Únete a Ímpetu US y usa mi código de referido: "+code;
    if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>notify("Código de referido copiado.")).catch(()=>notify("Código: "+code));
    else notify("Código: "+code);
  });
  byId("attachReferral")?.addEventListener("click",async()=>{
    const input=byId("referralInput"),code=input?.value.trim();if(!code)return notify("Escribe un código de referido.");
    const result=await socialAction("referral_attach",{code});if(result){input.value="";await loadCommunity();notify("Código vinculado. El bono se activa tras tu primera actividad recompensada.");}
  });
  byId("createAlliance")?.addEventListener("click",async()=>{
    const input=byId("allianceName"),name=input?.value.trim();if(!name)return notify("Escribe el nombre de la alianza.");
    const result=await socialAction("alliance_create",{name});if(result){input.value="";await loadCommunity();notify("Alianza creada. Código: "+result.invite_code);}
  });
  byId("joinAlliance")?.addEventListener("click",async()=>{
    const input=byId("allianceInvite"),invite_code=input?.value.trim();if(!invite_code)return notify("Escribe el código de invitación.");
    const result=await socialAction("alliance_join",{invite_code});if(result){input.value="";await loadCommunity();notify("Te has unido a "+result.name+".");}
  });
  byId("leaveAlliance")?.addEventListener("click",async()=>{
    const result=await socialAction("alliance_leave");if(result){await loadCommunity();notify("Has salido de la alianza.");}
  });
  byId("disbandAlliance")?.addEventListener("click",async()=>{
    if(!window.confirm("¿Cerrar definitivamente tu alianza? Se eliminará la membresía de todos sus integrantes."))return;
    const result=await socialAction("alliance_disband");if(result){await loadCommunity();notify("La alianza ha sido cerrada.");}
  });
  byId("refreshLeaderboard")?.addEventListener("click",loadLeaderboard);
  byId("publishMarketItem")?.addEventListener("click",async()=>{
    const item_id=byId("marketItemSelect")?.value,price_us=Number(byId("marketPriceInput")?.value);
    if(!item_id||!Number.isSafeInteger(price_us)||price_us<1)return notify("Selecciona un artículo y un precio entero válido.");
    const result=await socialAction("market_list",{item_id,price_us});
    if(result){byId("marketPriceInput").value="";const state=await window.IMPETU_API("load");applyServerState(state);await loadCommunity();notify("Artículo publicado. Queda reservado en el servidor.");}
  });

  const badgeCatalog=[
    {id:"first",icon:"🏅",name:"Primera victoria"},
    {id:"five",icon:"⚒️",name:"Constancia"},
    {id:"streak3",icon:"🔥",name:"Racha de 3 días"},
    {id:"expert",icon:"👑",name:"Maestría experta"},
    {id:"streak7",icon:"🔥",name:"Racha de 7 días"},
    {id:"work20",icon:"⚒",name:"Operador veterano"},
    {id:"firstBusiness",icon:"🏙",name:"Primer negocio"},
    {id:"empire5",icon:"🏛",name:"Distrito en expansión"},
    {id:"specialOwner",icon:"✨",name:"Megaproyecto"},
    {id:"collector10",icon:"💎",name:"Coleccionista"},
    {id:"energyOperator",icon:"⚡",name:"Imperio en marcha"},
    {id:"marketEvolved",icon:"◇",name:"Evolución de mercado"}
  ];
  function localDateKey(date=new Date()){return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");}
  function getDailyTask(){
    const all=Object.values(workCatalog).flatMap(v=>v.tasks);
    const day=Math.floor(new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()).getTime()/86400000);
    return all[((day%all.length)+all.length)%all.length];
  }
  function syncDaily(){
    const today=localDateKey();
    if(demo.dailyDate!==today){demo.dailyDate=today;demo.dailyDone=false;saveDemo();}
  }
  function awardBadge(id){
    if(!demo.badges.includes(id)){demo.badges.push(id);const b=badgeCatalog.find(x=>x.id===id);if(b)notify("¡Nueva insignia desbloqueada: "+b.name+"!");}
  }
  syncDaily();
  function escapeText(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function selectJob(job){
    if(running)return;
    selectedJob=job;selectedTask=null;
    const config=workCatalog[job],preview=byId("workPreview");
    document.querySelectorAll(".work-card").forEach(card=>card.classList.toggle("is-selected",card.querySelector("[data-work]")?.dataset.work===job));
    byId("workPreviewTitle").textContent=job;
    byId("workPreviewText").textContent="Selecciona una actividad y completa el desafío para registrar tu progreso.";
    byId("workTaskPicker").innerHTML=config.tasks.map((task,i)=>'<button type="button" class="work-task-choice" data-task-index="'+i+'"><span>0'+(i+1)+'</span>'+escapeText(task)+'<b>SELECCIONAR ↗</b></button>').join("");
    byId("arcadeMessage").textContent="PREPARA TU ESTRATEGIA";
    gameMode=job==="Trabajo básico"?"basic":job==="Trabajo profesional"?"pro":"expert";gameId=gameByTask[config.tasks[0]];renderReadyGame();
    byId("arcadeScore").textContent="0 / "+(job==="Trabajo básico"?6:job==="Trabajo profesional"?4:3)+" OBJETIVOS";
    byId("arcadeTimer").textContent=String(gameTimers[gameMode]);
    byId("arcadeProgress").style.width="0%";
    byId("workEnergyCost").textContent=config.energy+" puntos";
    byId("workReward").textContent="+"+config.reward+" US";
    byId("workPreviewFoot").textContent="Completa el minijuego para recibir US en tu saldo de juego. El saldo elegible podrá convertirse a USDT cuando la conversión esté habilitada y se cumplan sus reglas.";
    preview.hidden=false;
    const workView=byId("workView");
    const energyPanel=workView?.querySelector(".work-status");
    if(energyPanel&&energyPanel.previousElementSibling!==preview)energyPanel.before(preview);
    renderDemo();
    if(!tg)preview.scrollIntoView({behavior:"auto",block:"start"});
  }
  document.querySelectorAll("[data-work]").forEach(button=>button.addEventListener("click",()=>selectJob(button.dataset.work)));
  byId("workTaskPicker")?.addEventListener("click",event=>{
    const choice=event.target.closest("[data-task-index]");if(!choice||running||!selectedJob)return;
    selectedTask=workCatalog[selectedJob].tasks[Number(choice.dataset.taskIndex)];
    gameId=gameByTask[selectedTask];
    byId("workTaskPicker").querySelectorAll("button").forEach(b=>b.classList.toggle("selected",b===choice));
    byId("arcadeMessage").textContent="MINIJUEGO: "+gameNames[gameId];
    renderReadyGame();renderDemo();
  });
  async function finishWork(){
    clearInterval(workInterval);workInterval=null;running=false;
    const config=workCatalog[selectedJob];
    const result=await runEconomyAction("work_complete",{job:selectedJob,task:selectedTask,challenge_id:window.IMPETU_WORK_CHALLENGE});if(!result)return;window.IMPETU_WORK_CHALLENGE=null;
    demo.energy=Number(result.energy??demo.energy);
    const record={job:selectedJob,task:selectedTask,reward:config.reward,when:new Date().toLocaleString("es-ES")};
    demo.completed.push(record);demo.history.push(record);saveDemo();
    byId("workPreviewFoot").textContent="Resultado: +"+config.reward+" US en tu saldo de juego. El saldo elegible podrá convertirse a USDT cuando la conversión esté habilitada y se cumplan sus reglas.";
    notify("Jornada completada: +"+config.reward+" US. Energía restante: "+demo.energy+".");
    renderDemo();
  }

  let gameMode="basic", gameId="sort-files", gameState={}, gameStep=0, gameTotal=0, gameSequence=[], gameMatched=[], gameChosen=[];
  const gameByTask={
    "Organizar archivos digitales":"sort-files",
    "Revisar registros y datos":"audit-records",
    "Clasificar inventario virtual":"inventory-memory",
    "Preparar una campaña digital":"campaign-funnel",
    "Diseñar un catálogo comercial":"catalog-pairs",
    "Analizar resultados de ventas":"sales-analytics",
    "Planificar expansión empresarial":"expansion-route",
    "Optimizar operaciones del imperio":"operations-balance",
    "Evaluar oportunidades de mercado":"market-assets"
  };
  const gameNames={
    "sort-files":"CLASIFICA LOS ARCHIVOS",
    "audit-records":"DETECTA LOS REGISTROS ANÓMALOS",
    "inventory-memory":"MEMORIA DE INVENTARIO",
    "campaign-funnel":"CONSTRUYE EL EMBUDO DIGITAL",
    "catalog-pairs":"EMPAREJA EL CATÁLOGO",
    "sales-analytics":"ANALIZA LAS VENTAS",
    "expansion-route":"TRAZA LA RUTA DE EXPANSIÓN",
    "operations-balance":"EQUILIBRA LAS OPERACIONES",
    "market-assets":"EVALÚA LOS ACTIVOS DEL MERCADO"
  };
  const gameTimers={basic:20,pro:25,expert:30};
  function setGameSurface(markup){byId("miniGameSurface").innerHTML=markup;}
  function renderReadyGame(){
    setGameSurface('<div class="mini-game-ready">'+gameNames[gameId]+'<br><small style="color:#b8acd4">Selecciona tu actividad y pulsa INICIAR MINIJUEGO</small></div>');
    byId("arcadeScore").textContent="0 / 1 OBJETIVOS";
  }
  function gameHeader(title,sub){
    return '<div class="unique-game"><div class="unique-game-title">'+title+'</div><div class="unique-game-sub">'+sub+'</div>';
  }
  function renderGame(){
    let html="", count=gameStep;
    if(gameId==="sort-files"){
      const item=gameState.items[gameStep];
      html=gameHeader("CENTRO DE ARCHIVOS","Clasifica cada elemento en su carpeta correcta")+
        '<div class="game-item-card"><span>ARCHIVO '+(gameStep+1)+' / 6</span><strong>'+item.icon+' '+item.name+'</strong><small>Tipo de archivo: '+item.type+'</small></div>'+
        '<div class="game-choice-grid">'+["DOCUMENTOS","IMÁGENES","DATOS"].map(v=>'<button data-game-action="sort" data-value="'+v+'">'+v+'</button>').join("")+'</div></div>';
      count=gameStep;
    }else if(gameId==="audit-records"){
      html=gameHeader("AUDITORÍA DE DATOS","Marca los 3 registros que contienen errores")+
        '<div class="audit-list">'+gameState.rows.map((r,i)=>'<button class="audit-row '+(gameChosen.includes(i)?"selected":"")+'" data-game-action="audit" data-index="'+i+'"><span>#'+(i+1)+'</span><b>'+r.label+'</b><small>'+r.value+'</small><i>'+(gameChosen.includes(i)?"MARCADO":"REVISAR")+'</i></button>').join("")+'</div></div>';
      count=gameChosen.length;
    }else if(gameId==="inventory-memory"){
      html=gameHeader("ALMACÉN CENTRAL","Encuentra las 4 parejas de productos")+
        '<div class="memory-grid">'+gameState.cards.map((v,i)=>'<button class="memory-card '+(gameMatched.includes(i)?"matched":"")+'" data-game-action="memory" data-index="'+i+'">'+(gameMatched.includes(i)||gameChosen.includes(i)?v:"?")+'</button>').join("")+'</div></div>';
      count=gameMatched.length/2;
    }else if(gameId==="campaign-funnel"){
      html=gameHeader("ESTRATEGIA DE CAMPAÑA","Ordena las fases desde el primer contacto hasta la fidelización")+
        '<div class="funnel-progress">'+gameState.order.map((v,i)=>'<span class="'+(i<gameStep?"done":"")+'">'+(i<gameStep?v:"?")+'</span>').join("")+'</div>'+
        '<div class="game-choice-grid">'+gameState.options.map(v=>'<button data-game-action="funnel" data-value="'+v+'">'+v+'</button>').join("")+'</div></div>';
      count=gameStep;
    }else if(gameId==="catalog-pairs"){
      html=gameHeader("DISEÑO DE CATÁLOGO","Une cada producto con su categoría")+
        '<div class="catalog-pairs">'+gameState.tiles.map((v,i)=>'<button class="catalog-tile '+(gameMatched.includes(i)?"matched":"")+'" data-game-action="catalog" data-index="'+i+'">'+(gameMatched.includes(i)?"✓":v.label)+'</button>').join("")+'</div></div>';
      count=gameMatched.length/2;
    }else if(gameId==="sales-analytics"){
      const round=gameState.rounds[gameStep];
      html=gameHeader("PANEL DE VENTAS","En cada ronda, selecciona la región con mayor facturación")+
        '<div class="sales-chart">'+round.values.map((v,i)=>'<button class="sales-bar" data-game-action="sales" data-index="'+i+'"><span style="height:'+v+'px"></span><small>'+round.labels[i]+'</small></button>').join("")+'</div><div class="sales-round">RONDA '+(gameStep+1)+' / 3</div></div>';
      count=gameStep;
    }else if(gameId==="expansion-route"){
      html=gameHeader("MAPA DE EXPANSIÓN","Elige el siguiente destino estratégico en el orden correcto")+
        '<div class="route-current">DESTINO '+(gameStep+1)+' / 4</div><div class="route-options">'+gameState.options.map(v=>'<button data-game-action="route" data-value="'+v+'">'+v+'</button>').join("")+'</div></div>';
      count=gameStep;
    }else if(gameId==="operations-balance"){
      html=gameHeader("SALA DE CONTROL","Selecciona una potencia para cada módulo. El total debe ser 12")+
        '<div class="operation-total">POTENCIA TOTAL <b>'+gameChosen.reduce((a,b)=>a+b,0)+' / 12</b></div>'+
        '<div class="operation-slots">'+[0,1,2].map((v)=>'<div class="operation-slot"><span>MÓDULO '+(v+1)+'</span><div>'+[2,3,4,5,6].map(n=>'<button class="'+(gameChosen[v]===n?"selected":"")+'" data-game-action="power" data-slot="'+v+'" data-value="'+n+'">'+n+'</button>').join("")+'</div></div>').join("")+'</div><button class="game-confirm" data-game-action="balance">CONFIRMAR CONFIGURACIÓN</button></div>';
      count=gameChosen.filter(v=>v!==null).length;
    }else if(gameId==="market-assets"){
      const total=gameChosen.reduce((sum,i)=>sum+gameState.assets[i].value,0);
      html=gameHeader("MESA DE OPORTUNIDADES","Selecciona exactamente 3 activos para alcanzar 19 puntos")+
        '<div class="operation-total">VALOR SELECCIONADO <b>'+total+' / 19</b></div><div class="market-tiles">'+gameState.assets.map((v,i)=>'<button class="market-tile '+(gameChosen.includes(i)?"selected":"")+'" data-game-action="asset" data-index="'+i+'" '+(gameChosen.length>=3&&!gameChosen.includes(i)?"disabled":"")+'>'+v.name+'<br><b>'+v.value+'</b></button>').join("")+'</div></div>';
      count=gameChosen.length;
    }
    setGameSurface(html);
    const totals={"sort-files":6,"audit-records":3,"inventory-memory":4,"campaign-funnel":4,"catalog-pairs":3,"sales-analytics":3,"expansion-route":4,"operations-balance":3,"market-assets":3};
    gameTotal=totals[gameId];
    byId("arcadeScore").textContent=count+" / "+gameTotal+" "+(gameId==="inventory-memory"||gameId==="catalog-pairs"?"PAREJAS":"OBJETIVOS");
    byId("arcadeProgress").style.width=(count/gameTotal*100)+"%";
  }
  function initGame(){
    gameStep=0;gameMatched=[];gameChosen=[];
    if(gameId==="sort-files")gameState={items:[
      {icon:"📄",name:"informe_anual.pdf",type:"PDF",answer:"DOCUMENTOS"},
      {icon:"🖼️",name:"imperio_logo.png",type:"PNG",answer:"IMÁGENES"},
      {icon:"📊",name:"ventas_abril.csv",type:"CSV",answer:"DATOS"},
      {icon:"📷",name:"local_nuevo.jpg",type:"JPG",answer:"IMÁGENES"},
      {icon:"📝",name:"contrato.docx",type:"DOCX",answer:"DOCUMENTOS"},
      {icon:"📈",name:"balance.xlsx",type:"XLSX",answer:"DATOS"}]};
    if(gameId==="audit-records")gameState={rows:[
      {label:"Factura #1042",value:"125.00 US",bad:false},{label:"Factura #1043",value:"980.00 US",bad:true},
      {label:"Factura #1044",value:"210.00 US",bad:false},{label:"Factura #1045",value:"-45.00 US",bad:true},
      {label:"Factura #1046",value:"315.00 US",bad:false},{label:"Factura #1047",value:"99999 US",bad:true}]};
    if(gameId==="inventory-memory")gameState={cards:["📦","⚙️","💎","🧪","📦","🧪","💎","⚙️"].sort(()=>Math.random()-.5)};
    if(gameId==="campaign-funnel")gameState={order:["ATRAER","CONECTAR","CONVERTIR","FIDELIZAR"],options:["FIDELIZAR","ATRAER","CONVERTIR","CONECTAR"].sort(()=>Math.random()-.5)};
    if(gameId==="catalog-pairs")gameState={tiles:[{label:"☕ Café",pair:"cafe"},{label:"⚙️ Motor",pair:"motor"},{label:"💻 Digital",pair:"digital"},{label:"🧾 Bebidas",pair:"cafe"},{label:"🔩 Repuestos",pair:"motor"},{label:"📱 Tecnología",pair:"digital"}].sort(()=>Math.random()-.5)};
    if(gameId==="sales-analytics")gameState={rounds:[
      {labels:["NORTE","SUR","ESTE","OESTE"],values:[48,82,35,61],answer:1},
      {labels:["WEB","TIENDA","APP","SOCIAL"],values:[75,42,91,58],answer:2},
      {labels:["A","B","C","D"],values:[64,88,53,39],answer:1}]};
    if(gameId==="expansion-route")gameState={route:["PUERTO","CENTRO","DISTRITO TECH","ZONA COMERCIAL"],options:["ZONA COMERCIAL","PUERTO","DISTRITO TECH","CENTRO"].sort(()=>Math.random()-.5)};
    if(gameId==="operations-balance")gameChosen=[null,null,null];
    if(gameId==="market-assets")gameState={assets:[{name:"TECNOLOGÍA",value:4},{name:"LOGÍSTICA",value:7},{name:"COMERCIO",value:3},{name:"ENERGÍA",value:8},{name:"DATOS",value:5},{name:"DISEÑO",value:2}]};
    renderGame();
  }
  function registerCorrect(){gameCombo++;gameBestCombo=Math.max(gameBestCombo,gameCombo);if(byId("arcadeCombo"))byId("arcadeCombo").textContent="COMBO x"+gameCombo;}
  function gamePenalty(seconds,message){
    gameErrors++;gameCombo=0;if(byId("arcadeCombo"))byId("arcadeCombo").textContent="COMBO x0";remaining=Math.max(1,remaining-seconds);
    byId("arcadeMessage").textContent=message+" · -"+seconds+" s";
  }
  async function finishArcade(success){
    clearInterval(workInterval);clearTimeout(targetTimeout);workInterval=null;targetTimeout=null;running=false;
    if(success){
      const config=workCatalog[selectedJob];
      const elapsed=Math.max(1,Math.round((Date.now()-gameStartedAt)/1000));
      const accuracy=Math.max(0,Math.round(100*gameTotal/(gameTotal+gameErrors)));
      const speedBonus=remaining>=Math.ceil(gameTimers[gameMode]*0.5)?10:0;
      const comboBonus=Math.min(20,gameBestCombo*2);
      const previousXp=Number(demo.xp||0);
      const rewardResult=await runEconomyAction("work_complete",{job:selectedJob,task:selectedTask,challenge_id:window.IMPETU_WORK_CHALLENGE});
      if(!rewardResult){
        const failedChallenge=window.IMPETU_WORK_CHALLENGE;window.IMPETU_WORK_CHALLENGE=null;
        const cancelResult=failedChallenge?await runEconomyAction("work_cancel",{challenge_id:failedChallenge}):null;
        const sessionMessage=cancelResult?"LA SESIÓN SE CERRÓ.":"LA SESIÓN SE LIBERARÁ AUTOMÁTICAMENTE EN UNOS MINUTOS.";
        byId("arcadeMessage").textContent="RETO SUPERADO, PERO LA RECOMPENSA NO SE ACREDITÓ. "+sessionMessage+" PUEDES INTENTARLO DE NUEVO.";
        byId("workPreviewFoot").textContent="No se acreditó ninguna recompensa. Tu saldo y XP siguen siendo los confirmados por el servidor.";
        renderDemo();return;
      }
      window.IMPETU_WORK_CHALLENGE=null;
      const serverXpEarned=Math.max(0,Number(rewardResult.xp||0)-previousXp);
      demo.energy=Number(rewardResult.energy??demo.energy);
      const record={job:selectedJob,task:selectedTask,reward:config.reward,xp:serverXpEarned,accuracy,elapsed,errors:gameErrors,combo:gameBestCombo,score:Math.max(0,Math.round(accuracy*0.8+Math.max(0,remaining)*2+gameBestCombo*3)),when:new Date().toLocaleString("es-ES")};
      demo.completed.push(record);demo.history=Array.isArray(demo.history)?demo.history:[];demo.history.push(record);
      saveDemo();
      completeOnboardingStep("work");
      byId("arcadeMessage").textContent="¡RETO SUPERADO! +"+config.reward+" US · +"+record.xp+" XP";
      byId("workPreviewFoot").textContent="RESULTADO · "+record.score+" PUNTOS · "+accuracy+"% PRECISIÓN · "+elapsed+" s · "+gameErrors+" ERRORES · MEJOR COMBO x"+gameBestCombo+" · +"+record.xp+" XP"+". US acreditados en tu saldo de juego; el saldo elegible podrá convertirse a USDT cuando la conversión esté habilitada y se cumplan sus reglas.";
      notify("¡Victoria! +"+config.reward+" US acreditados en tu billetera y +"+record.xp+" XP. Racha: "+demo.streak+".");
    }else{
      if(window.IMPETU_WORK_CHALLENGE){const challenge=window.IMPETU_WORK_CHALLENGE;window.IMPETU_WORK_CHALLENGE=null;await runEconomyAction("work_cancel",{challenge_id:challenge});}
      byId("arcadeMessage").textContent="TIEMPO AGOTADO · INTÉNTALO OTRA VEZ";
      byId("workPreviewFoot").textContent="RETO NO SUPERADO · "+gameErrors+" errores · "+Math.max(0,Math.round((Date.now()-gameStartedAt)/1000))+" s. No se descontó energía ni se añadieron recompensas.";
      notify("Se acabó el tiempo. No se añadieron US ni XP y conservas tu energía.");
    }
    renderDemo();
  }
  byId("startWorkButton")?.addEventListener("click",async()=>{
    if(running||!selectedJob||!selectedTask)return;
    const config=workCatalog[selectedJob];if(demo.energy<config.energy){notify("No tienes energía suficiente para este reto.");return;}
    const startResult=await runEconomyAction("work_start",{job:selectedJob});if(!startResult)return;
    window.IMPETU_WORK_CHALLENGE=startResult.challenge_id;
    syncDaily();gameErrors=0;gameCombo=0;gameBestCombo=0;if(byId("arcadeCombo"))byId("arcadeCombo").textContent="COMBO x0";gameStartedAt=Date.now();running=true;const level=Math.floor((demo.xp||0)/100)+1;remaining=Math.max(12,gameTimers[gameMode]-Math.min(8,level-1));initGame();
    byId("arcadeMessage").textContent="¡A JUGAR! COMPLETA EL OBJETIVO";
    renderDemo();
    if(!tg)byId("workPreview")?.scrollIntoView({behavior:"auto",block:"start"});
    workInterval=setInterval(()=>{
      remaining--;byId("arcadeTimer").textContent=String(remaining);
      if(remaining<=0)finishArcade(false);
    },1000);
  });
  byId("arcadeArena")?.addEventListener("click",event=>{
    const action=event.target.closest("[data-game-action]");if(!action||!running)return;
    if(tg&&tg.HapticFeedback)tg.HapticFeedback.impactOccurred("light");
    const idx=Number(action.dataset.index),value=action.dataset.value;
    if(gameId==="sort-files"&&action.dataset.gameAction==="sort"){
      if(value===gameState.items[gameStep].answer){registerCorrect();gameStep++;if(gameStep===6){finishArcade(true);return;}renderGame();}
      else gamePenalty(2,"CARPETA INCORRECTA");
    }else if(gameId==="audit-records"&&action.dataset.gameAction==="audit"){
      if(gameChosen.includes(idx))return;
      if(gameState.rows[idx].bad){registerCorrect();gameChosen.push(idx);if(gameChosen.length===3){finishArcade(true);return;}renderGame();}
      else gamePenalty(2,"REGISTRO CORRECTO · NO MARCAR");
    }else if(gameId==="inventory-memory"&&action.dataset.gameAction==="memory"){
      if(gameMatched.includes(idx)||gameChosen.includes(idx))return;
      gameChosen.push(idx);
      if(gameChosen.length===2){
        const [a,b]=gameChosen;
        if(gameState.cards[a]===gameState.cards[b]){
          gameMatched.push(a,b);registerCorrect();gameChosen=[];
          if(gameMatched.length===8){finishArcade(true);return;}
          renderGame();
        }else{
          renderGame();
          const wrong=gameChosen.slice();gameChosen=[];
          setTimeout(()=>{if(running){renderGame();gamePenalty(2,"PAREJA INCORRECTA");}},450);
        }
      }else renderGame();
    }else if(gameId==="campaign-funnel"&&action.dataset.gameAction==="funnel"){
      if(value===gameState.order[gameStep]){registerCorrect();gameStep++;if(gameStep===4){finishArcade(true);return;}renderGame();}
      else gamePenalty(2,"FASE FUERA DE ORDEN");
    }else if(gameId==="catalog-pairs"&&action.dataset.gameAction==="catalog"){
      if(gameMatched.includes(idx)||gameChosen.includes(idx))return;
      gameChosen.push(idx);
      if(gameChosen.length===2){
        const [a,b]=gameChosen;
        if(gameState.tiles[a].pair===gameState.tiles[b].pair){
          gameMatched.push(a,b);registerCorrect();gameChosen=[];
          if(gameMatched.length===6){finishArcade(true);return;}
          renderGame();
        }else{
          renderGame();gameChosen=[];
          setTimeout(()=>{if(running){renderGame();gamePenalty(2,"ESE PAR NO COINCIDE");}},450);
        }
      }else renderGame();
    }else if(gameId==="sales-analytics"&&action.dataset.gameAction==="sales"){
      if(idx===gameState.rounds[gameStep].answer){registerCorrect();gameStep++;if(gameStep===3){finishArcade(true);return;}renderGame();}
      else gamePenalty(3,"ANÁLISIS INCORRECTO");
    }else if(gameId==="expansion-route"&&action.dataset.gameAction==="route"){
      if(value===gameState.route[gameStep]){registerCorrect();gameStep++;if(gameStep===4){finishArcade(true);return;}renderGame();}
      else gamePenalty(2,"RUTA INEFICIENTE");
    }else if(gameId==="operations-balance"&&action.dataset.gameAction==="power"){
      gameChosen[Number(action.dataset.slot)]=Number(value);renderGame();
    }else if(gameId==="operations-balance"&&action.dataset.gameAction==="balance"){
      const total=gameChosen.reduce((a,b)=>a+(b||0),0);
      if(gameChosen.every(v=>v!==null)&&total===12){registerCorrect();finishArcade(true);}
      else gamePenalty(3,"CONFIGURACIÓN DESEQUILIBRADA");
    }else if(gameId==="market-assets"&&action.dataset.gameAction==="asset"){
      if(gameChosen.includes(idx)||gameChosen.length>=3)return;
      gameChosen.push(idx);
      const total=gameChosen.reduce((sum,i)=>sum+gameState.assets[i].value,0);
      if(gameChosen.length===3){
        if(total===19){registerCorrect();finishArcade(true);return;}
        gameChosen=[];gamePenalty(3,"CARTERA INCORRECTA");
      }
      renderGame();
    }
  });
  byId("dailyWorkButton")?.addEventListener("click",()=>{
    if(demo.dailyDone){notify("Ya completaste el desafío de hoy.");return;}
    const task=getDailyTask();
    const job=Object.keys(workCatalog).find(key=>workCatalog[key].tasks.includes(task));
    navigate("trabajar");selectJob(job);
    const index=workCatalog[job].tasks.indexOf(task);
    const choice=byId("workTaskPicker")?.querySelector('[data-task-index="'+index+'"]');
    if(choice)choice.click();
    notify("Desafío diario seleccionado: "+task);
  });
  byId("resetWorkButton")?.addEventListener("click",()=>{
    if(running){clearInterval(workInterval);clearTimeout(targetTimeout);workInterval=null;targetTimeout=null;running=false;}
    if(window.IMPETU_WORK_CHALLENGE){const challenge=window.IMPETU_WORK_CHALLENGE;window.IMPETU_WORK_CHALLENGE=null;runEconomyAction("work_cancel",{challenge_id:challenge});}
    selectedJob=null;selectedTask=null;
    document.querySelectorAll(".work-card").forEach(card=>card.classList.remove("is-selected"));
    byId("workPreview").hidden=true;notify("Jornada cerrada. Tu experiencia, historial y saldo se conservaron.");renderDemo();
  });
  renderDemo();
  byId("businessGrid")?.addEventListener("click",async event=>{
    const toggle=event.target.closest("[data-empire-toggle]");
    if(toggle&&!toggle.disabled){const id=toggle.dataset.empireToggle;const result=await runEconomyAction("empire_toggle",{id});if(result){notify(result.active?"Operación iniciada. Consumirá energía por hora.":"Operación detenida.");renderDemo();}return;}
    const button=event.target.closest("[data-empire-action]");if(!button||button.disabled)return;
    handleEmpireAction(button.dataset.empireAction,button.dataset.empireId);
  });

  byId("empireCity")?.addEventListener("click",event=>{const btn=event.target.closest("[data-city-business]");if(!btn)return;const id=btn.dataset.cityBusiness;const card=byId("businessGrid")?.querySelector('[data-empire-card="'+id+'"]');if(card){if(!tg)card.scrollIntoView({behavior:"auto",block:"center"});card.classList.add("city-highlight");setTimeout(()=>card.classList.remove("city-highlight"),1400);}});
  document.querySelectorAll("[data-special-buy]").forEach(button=>button.addEventListener("click",async()=>{const id=button.dataset.specialBuy,b=specialCatalog[id];if(!b||demo.specialOwned[id])return;const result=await runEconomyAction("special_buy",{id});if(result)notify("¡"+b.name+" ya forma parte de tu ciudad!");}));
  byId("allianceCreate")?.addEventListener("click",()=>navigate("comunidad"));

    byId("empireCollectButton")?.addEventListener("click",async()=>{
    const result=await runEconomyAction("empire_collect");if(result)notify(result.amount>0?"Has cobrado "+result.amount+" US de tus empresas.":"Todavía no hay ingresos acumulados.");
  });
  document.querySelectorAll("[data-reward]").forEach(button=>button.addEventListener("click",()=>notify("Esta campaña solo podrá activarse cuando su presupuesto esté confirmado y reservado.")));
  byId("profileRefresh")?.addEventListener("click",()=>refreshProfile(true));
  // La pestaña activa y el contenido se actualizan juntos para mantener cada sección independiente.


  
})();