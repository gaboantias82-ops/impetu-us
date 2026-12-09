(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) {
    tg.ready(); tg.expand();
    try {
      const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (user) {
        const name = user.first_name || user.username || "Jugador";
        ["playerName","profileName"].forEach(id => { const el=document.getElementById(id); if(el) el.textContent=name; });
        ["playerInitial","profileInitial"].forEach(id => { const el=document.getElementById(id); if(el) el.textContent=name.charAt(0).toUpperCase(); });
        const photo=document.getElementById("profilePhoto");
        if(photo && user.photo_url){ photo.src=user.photo_url; photo.hidden=false; const fallback=document.getElementById("profileInitial"); if(fallback) fallback.style.visibility="hidden"; }
        document.querySelector(".avatar").textContent = name.charAt(0).toUpperCase();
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
    misiones: document.getElementById("missionsView"),
    recompensas: document.getElementById("rewardsView"),
    mercado: document.getElementById("marketView"),
    perfil: document.getElementById("profileView"),
    tareas: document.getElementById("tasksView"),
    retiros: document.getElementById("withdrawalsView")
  };
  const homeItems = [...document.querySelectorAll("[data-home-content]")];
  function navigate(action) {
    if (!Object.prototype.hasOwnProperty.call(views, action)) { notify("Esta sección se habilitará en una próxima fase."); return; }
    homeItems.forEach(el => el.hidden = action !== "inicio");
    Object.entries(views).forEach(([key,view]) => { if(view) view.hidden = key !== action; });
    document.querySelectorAll(".nav-item").forEach(item => {
      const key = item.dataset.action;
      item.classList.toggle("active", key === action || (action === "negocios" && key === "negocios"));
    });
    const view=views[action];
    if(view) view.scrollIntoView({behavior:"smooth",block:"start"});
    else if(action==="inicio") window.scrollTo({top:0,behavior:"smooth"});
    const messages={
      inicio:"Estás en Inicio.",
      trabajar:"Centro de Trabajo.",
      negocios:"Tu Imperio: catálogo de negocios.",
      energia:"Centro de Energía.",
      misiones:"Centro de Misiones.",
      recompensas:"Centro de recompensas y economía.",
      mercado:"Mercado de jugadores.",
      perfil:"Tu perfil de jugador.",
      tareas:"Tareas y anuncios: vitrina de demostración.",
      retiros:"Consulta las condiciones previstas. Los pagos siguen desactivados."
    };
    notify(messages[action] || "Sección en preparación.");
  }
  document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click",()=>navigate(button.dataset.action)));
  // Simulador local de trabajo: los valores no tienen valor monetario ni se envían al servidor.
  const workCatalog = {
    "Trabajo básico": {energy:10,reward:25,icon:"⌁",tasks:["Organizar archivos digitales","Revisar registros y datos","Clasificar inventario virtual"]},
    "Trabajo profesional": {energy:20,reward:55,icon:"⚒",tasks:["Preparar una campaña digital","Diseñar un catálogo comercial","Analizar resultados de ventas"]},
    "Trabajo experto": {energy:30,reward:90,icon:"♛",tasks:["Planificar expansión empresarial","Optimizar operaciones del imperio","Evaluar oportunidades de mercado"]}
  };
  const demoKey="impetu_work_demo_v1";
  let demo={balance:500,energy:100,completed:[],history:[]};
  try { const saved=JSON.parse(localStorage.getItem(demoKey)||"null"); if(saved && typeof saved.balance==="number" && typeof saved.energy==="number"){demo={...demo,...saved};} } catch(_){}
  let selectedJob=null, selectedTask=null, running=false, remaining=20, workInterval=null;
  const byId=id=>document.getElementById(id);
  function saveDemo(){try{localStorage.setItem(demoKey,JSON.stringify(demo));}catch(_){}}
  function renderDemo(){
    if(byId("balance")) byId("balance").textContent=String(demo.balance);
    if(byId("workEnergyValue")) byId("workEnergyValue").textContent=String(demo.energy);
    if(byId("workCompletedCount")) byId("workCompletedCount").textContent=demo.completed.length+" COMPLETADAS";
    if(byId("workTestLogBody")) byId("workTestLogBody").innerHTML=demo.history.length?demo.history.slice().reverse().slice(0,6).map(x=>'<div class="work-log-entry"><span>✓</span><div><strong>'+escapeText(x.task)+'</strong><small>'+escapeText(x.job)+' · '+escapeText(x.when)+'</small></div><b>+'+x.reward+' US</b></div>').join(""):"Aún no has completado ninguna jornada de prueba.";
    document.querySelectorAll(".work-card").forEach(card=>{const button=card.querySelector("[data-work]");if(button)button.disabled=running;});
    const start=byId("startWorkButton"); if(start){start.disabled=running||!selectedTask||!selectedJob||demo.energy<workCatalog[selectedJob].energy;start.textContent=running?"JORNADA EN CURSO…":(!selectedTask?"ELIGE UNA ACTIVIDAD":(demo.energy<workCatalog[selectedJob].energy?"ENERGÍA INSUFICIENTE":"INICIAR JORNADA · 20 SEGUNDOS"));}
    if(byId("workTimer")) byId("workTimer").textContent=running?remaining+" s":"20 s";
  }
  function escapeText(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function selectJob(job){
    if(running)return;
    selectedJob=job;selectedTask=null;
    const config=workCatalog[job],preview=byId("workPreview");
    document.querySelectorAll(".work-card").forEach(card=>card.classList.toggle("is-selected",card.querySelector("[data-work]")?.dataset.work===job));
    byId("workPreviewTitle").textContent=job;
    byId("workPreviewText").textContent="Selecciona una actividad concreta. Después podrás iniciar una jornada de prueba y observar su progreso.";
    byId("workTaskPicker").innerHTML=config.tasks.map((task,i)=>'<button type="button" class="work-task-choice" data-task-index="'+i+'"><span>0'+(i+1)+'</span>'+escapeText(task)+'<b>SELECCIONAR ↗</b></button>').join("");
    byId("workSceneIcon").textContent=config.icon;
    byId("workSceneStatus").textContent="ESPERANDO ACTIVIDAD";
    byId("workSceneDetail").textContent="Elige una de las tareas para preparar tu jornada.";
    byId("workSceneProgress").style.width="0%";
    byId("workEnergyCost").textContent=config.energy+" puntos";
    byId("workReward").textContent="+"+config.reward+" US";
    byId("workPreviewFoot").textContent="Simulación acelerada: 20 segundos representan una jornada de ejemplo. Los US son ficticios y locales; no son retirables.";
    preview.hidden=false;renderDemo();preview.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  document.querySelectorAll("[data-work]").forEach(button=>button.addEventListener("click",()=>selectJob(button.dataset.work)));
  byId("workTaskPicker")?.addEventListener("click",event=>{
    const choice=event.target.closest("[data-task-index]");if(!choice||running||!selectedJob)return;
    selectedTask=workCatalog[selectedJob].tasks[Number(choice.dataset.taskIndex)];
    byId("workTaskPicker").querySelectorAll("button").forEach(b=>b.classList.toggle("selected",b===choice));
    byId("workSceneStatus").textContent="ACTIVIDAD SELECCIONADA";
    byId("workSceneDetail").textContent=selectedTask+" · Listo para comenzar.";
    renderDemo();
  });
  function finishWork(){
    clearInterval(workInterval);workInterval=null;running=false;
    const config=workCatalog[selectedJob];demo.energy=Math.max(0,demo.energy-config.energy);demo.balance+=config.reward;
    const record={job:selectedJob,task:selectedTask,reward:config.reward,when:new Date().toLocaleString("es-ES")};
    demo.completed.push(record);demo.history.push(record);saveDemo();
    byId("workSceneStatus").textContent="JORNADA COMPLETADA";
    byId("workSceneDetail").textContent="¡Buen trabajo! Has terminado la actividad de prueba.";
    byId("workSceneProgress").style.width="100%";
    byId("workPreviewFoot").textContent="Resultado local de prueba: +"+config.reward+" US ficticios. No representan dinero real, no se transfieren y no se pueden retirar.";
    notify("Jornada completada: +"+config.reward+" US de prueba. Energía restante: "+demo.energy+".");
    renderDemo();
  }
  byId("startWorkButton")?.addEventListener("click",()=>{
    if(running||!selectedJob||!selectedTask)return;
    const config=workCatalog[selectedJob];if(demo.energy<config.energy){notify("No tienes energía suficiente para esta prueba.");return;}
    running=true;remaining=20;byId("workSceneStatus").textContent="JORNADA EN PROGRESO";
    byId("workSceneDetail").textContent="Trabajando: "+selectedTask+". Observa cómo avanza la jornada.";
    byId("workSceneProgress").style.width="0%";renderDemo();
    workInterval=setInterval(()=>{remaining--;byId("workTimer").textContent=remaining+" s";byId("workSceneProgress").style.width=((20-remaining)/20*100)+"%";if(remaining<=0)finishWork();},1000);
  });
  byId("resetWorkButton")?.addEventListener("click",()=>{
    if(running){clearInterval(workInterval);workInterval=null;running=false;}
    demo={balance:500,energy:100,completed:[],history:[]};saveDemo();selectedJob=null;selectedTask=null;
    document.querySelectorAll(".work-card").forEach(card=>card.classList.remove("is-selected"));
    byId("workPreview").hidden=true;notify("Prueba reiniciada. Saldo y energía de demostración restaurados.");renderDemo();
  });
  renderDemo();
  document.querySelectorAll("[data-business]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.business+": propuesta en revisión. Aún no se realizan compras.")));
  document.querySelectorAll("[data-mission]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.mission+": misión de demostración. Todavía no se registra progreso ni se entregan premios.")));
  document.querySelectorAll("[data-reward]").forEach(button=>button.addEventListener("click",()=>notify("Esta campaña solo podrá activarse cuando su presupuesto esté confirmado y reservado.")));
  document.querySelectorAll("[data-membership]").forEach(button=>button.addEventListener("click",()=>notify("VIP "+button.dataset.membership+": la compra desde la web estará disponible cuando conectemos el proveedor de pagos. No se ha realizado ningún cobro.")));
  document.getElementById("profileButton").addEventListener("click",()=>navigate("perfil"));
  // La pestaña activa y el contenido se actualizan juntos para mantener cada sección independiente.
})();