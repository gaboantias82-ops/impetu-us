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
  let selectedJob=null, selectedTask=null, running=false, remaining=15, workInterval=null, targetTimeout=null, hits=0;
  const byId=id=>document.getElementById(id);
  function saveDemo(){try{localStorage.setItem(demoKey,JSON.stringify(demo));}catch(_){}}
  function renderDemo(){
    if(byId("balance")) byId("balance").textContent=String(demo.balance);
    if(byId("workEnergyValue")) byId("workEnergyValue").textContent=String(demo.energy);
    if(byId("workCompletedCount")) byId("workCompletedCount").textContent=demo.completed.length+" COMPLETADAS";
    if(byId("workTestLogBody")) byId("workTestLogBody").innerHTML=demo.history.length?demo.history.slice().reverse().slice(0,6).map(x=>'<div class="work-log-entry"><span>✓</span><div><strong>'+escapeText(x.task)+'</strong><small>'+escapeText(x.job)+' · '+escapeText(x.when)+'</small></div><b>+'+x.reward+' US</b></div>').join(""):"Aún no has completado ninguna jornada de prueba.";
    document.querySelectorAll(".work-card").forEach(card=>{const button=card.querySelector("[data-work]");if(button)button.disabled=running;});
    const start=byId("startWorkButton"); if(start){start.disabled=running||!selectedTask||!selectedJob||demo.energy<workCatalog[selectedJob].energy;start.textContent=running?"RETO EN CURSO…":(!selectedTask?"ELIGE UNA ACTIVIDAD":(demo.energy<workCatalog[selectedJob].energy?"ENERGÍA INSUFICIENTE":"INICIAR MINIJUEGO ↗"));}
    if(byId("workTimer")) byId("workTimer").textContent=running?remaining+" s":(gameMode==="basic"?"15 s":gameMode==="pro"?"20 s":"25 s");
    if(byId("arcadeEnergy")) byId("arcadeEnergy").textContent=selectedJob?workCatalog[selectedJob].energy:"—";
    if(byId("arcadeReward")) byId("arcadeReward").textContent=selectedJob?"+"+workCatalog[selectedJob].reward+" US":"—";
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
    byId("workSceneStatus").textContent="RETO ARCADE PREPARADO";
    byId("workSceneDetail").textContent="Cada nivel activa un minijuego distinto.";
    byId("workSceneProgress").style.width="0%";
    byId("arcadeMessage").textContent="PREPARA TU ESTRATEGIA";
    gameMode=job==="Trabajo básico"?"basic":job==="Trabajo profesional"?"pro":"expert";renderReadyGame();
    byId("arcadeScore").textContent="0 / "+(job==="Trabajo básico"?6:job==="Trabajo profesional"?4:3)+" OBJETIVOS";
    byId("arcadeTimer").textContent=job==="Trabajo básico"?"15":job==="Trabajo profesional"?"20":"25";
    byId("arcadeProgress").style.width="0%";
    byId("workEnergyCost").textContent=config.energy+" puntos";
    byId("workReward").textContent="+"+config.reward+" US";
    byId("workPreviewFoot").textContent="Minijuego de prueba local. Los US son ficticios y no representan dinero real ni retirables.";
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

  let gameMode="basic", sequence=[1,3,2,4], sequenceStep=0, marketTarget=19, marketValues=[4,7,3,8,5,2], marketPicked=[];
  function setGameSurface(markup){byId("miniGameSurface").innerHTML=markup;}
  function renderReadyGame(){
    const labels={"Trabajo básico":"RECOGE 6 FRAGMENTOS DE DATOS","Trabajo profesional":"CONECTA LOS NODOS EN EL ORDEN INDICADO","Trabajo experto":"FORMA EL VALOR OBJETIVO CON 3 ACTIVOS"};
    setGameSurface('<div class="mini-game-ready">'+labels[selectedJob]+'<br><small style="color:#b8acd4">Pulsa INICIAR JORNADA para jugar</small></div>');
  }
  function renderBasicTarget(){
    if(!running)return;
    const surface=byId("miniGameSurface"),w=surface.clientWidth,h=surface.clientHeight;
    const x=8+Math.random()*Math.max(0,w-54),y=8+Math.random()*Math.max(0,h-54);
    setGameSurface('<button type="button" class="game-fragment" data-game-action="fragment" aria-label="Recoger fragmento" style="left:'+x+'px;top:'+y+'px">✦</button>');
  }
  function renderSequence(){
    setGameSurface('<div class="sequence-game"><div class="sequence-hint">SECUENCIA: '+sequence.join(" → ")+'</div><div class="sequence-nodes">'+[1,2,3,4].map(n=>'<button type="button" class="sequence-node '+(sequence.indexOf(n)<sequenceStep?"done":"")+'" data-game-action="node" data-node="'+n+'">'+n+'</button>').join("")+'</div><small style="color:#c6b9e2">Activa los cuatro nodos en el orden correcto</small></div>');
  }
  function renderMarket(){
    const total=marketPicked.reduce((sum,i)=>sum+marketValues[i],0);
    setGameSurface('<div class="market-game"><div class="market-goal">OBJETIVO DEL MERCADO</div><div class="market-total">'+total+' / '+marketTarget+'</div><div class="market-tiles">'+marketValues.map((v,i)=>'<button type="button" class="market-tile '+(marketPicked.includes(i)?"selected":"")+'" data-game-action="asset" data-asset="'+i+'" '+(marketPicked.length>=3&&!marketPicked.includes(i)?"disabled":"")+'>'+v+' US</button>').join("")+'</div><small style="color:#c6b9e2">Selecciona exactamente 3 activos para alcanzar el valor</small></div>');
  }
  function updateGameProgress(){
    const count=gameMode==="basic"?hits:gameMode==="pro"?sequenceStep:marketPicked.length;
    const total=gameMode==="basic"?6:gameMode==="pro"?4:3;
    byId("arcadeScore").textContent=count+" / "+total+" "+(gameMode==="expert"?"ACTIVOS":"OBJETIVOS");
    byId("arcadeProgress").style.width=(count/total*100)+"%";
  }
  function finishArcade(success){
    clearInterval(workInterval);clearTimeout(targetTimeout);workInterval=null;targetTimeout=null;running=false;
    if(success){
      const config=workCatalog[selectedJob];demo.energy=Math.max(0,demo.energy-config.energy);demo.balance+=config.reward;
      const record={job:selectedJob,task:selectedTask,reward:config.reward,when:new Date().toLocaleString("es-ES")};
      demo.completed.push(record);demo.history.push(record);saveDemo();
      byId("arcadeMessage").textContent="¡RETO SUPERADO! +"+config.reward+" US";
      byId("workSceneStatus").textContent="OBJETIVO COMPLETADO";
      byId("workSceneDetail").textContent="Has superado el minijuego. Tu saldo de prueba ha aumentado.";
      byId("workPreviewFoot").textContent="¡Victoria! Se añadieron "+config.reward+" US ficticios al saldo local. No son dinero real ni se pueden retirar.";
      notify("¡Reto superado! +"+config.reward+" US de prueba. Tu saldo ahora es "+demo.balance+" US.");
    }else{
      byId("arcadeMessage").textContent="TIEMPO AGOTADO · INTÉNTALO OTRA VEZ";
      byId("workSceneStatus").textContent="RETO NO COMPLETADO";
      byId("workSceneDetail").textContent="El desafío quedó incompleto. No se otorgó recompensa ni se consumió energía.";
      byId("workPreviewFoot").textContent="Prueba fallida: no se descontó energía y no se añadieron US. Puedes volver a intentarlo.";
      notify("Se acabó el tiempo. No se añadieron US y conservas tu energía.");
    }
    renderDemo();
  }
  byId("startWorkButton")?.addEventListener("click",()=>{
    if(running||!selectedJob||!selectedTask)return;
    const config=workCatalog[selectedJob];if(demo.energy<config.energy){notify("No tienes energía suficiente para este reto.");return;}
    running=true;remaining=gameMode==="basic"?15:gameMode==="pro"?20:25;hits=0;sequenceStep=0;marketPicked=[];
    byId("arcadeMessage").textContent=gameMode==="basic"?"¡RECOGE LOS FRAGMENTOS!":gameMode==="pro"?"¡CONECTA LA SECUENCIA!":"¡OPTIMIZA TU MERCADO!";
    byId("workSceneStatus").textContent="RETO EN CURSO";
    byId("workSceneDetail").textContent="Completa el objetivo antes de que termine el tiempo.";
    if(gameMode==="basic")renderBasicTarget();else if(gameMode==="pro")renderSequence();else renderMarket();
    updateGameProgress();renderDemo();
    workInterval=setInterval(()=>{
      remaining--;byId("arcadeTimer").textContent=String(remaining);
      byId("arcadeProgress").style.width=((1-remaining/(gameMode==="basic"?15:gameMode==="pro"?20:25))*100)+"%";
      if(remaining<=0)finishArcade(false);
    },1000);
  });
  byId("arcadeArena")?.addEventListener("click",event=>{
    const action=event.target.closest("[data-game-action]");if(!action||!running)return;
    if(tg&&tg.HapticFeedback)tg.HapticFeedback.impactOccurred("light");
    if(action.dataset.gameAction==="fragment"&&gameMode==="basic"){
      hits++;updateGameProgress();if(hits>=6){finishArcade(true);return;}renderBasicTarget();
    }else if(action.dataset.gameAction==="node"&&gameMode==="pro"){
      const node=Number(action.dataset.node);
      if(node===sequence[sequenceStep]){
        sequenceStep++;updateGameProgress();if(sequenceStep>=sequence.length){finishArcade(true);return;}renderSequence();
      }else{
        remaining=Math.max(1,remaining-2);byId("arcadeMessage").textContent="NODO INCORRECTO · 2 s DE PENALIZACIÓN";
        action.classList.add("wrong");
      }
    }else if(action.dataset.gameAction==="asset"&&gameMode==="expert"){
      const index=Number(action.dataset.asset);if(marketPicked.includes(index)||marketPicked.length>=3)return;
      marketPicked.push(index);const total=marketPicked.reduce((sum,i)=>sum+marketValues[i],0);renderMarket();updateGameProgress();
      if(total===marketTarget&&marketPicked.length===3){finishArcade(true);}
      else if(total>=marketTarget||marketPicked.length===3){
        marketPicked=[];remaining=Math.max(1,remaining-3);renderMarket();updateGameProgress();
        byId("arcadeMessage").textContent="COMBINACIÓN INCORRECTA · 3 s DE PENALIZACIÓN";
      }
    }
  });
  byId("resetWorkButton")?.addEventListener("click",()=>{
    if(running){clearInterval(workInterval);clearTimeout(targetTimeout);workInterval=null;targetTimeout=null;running=false;}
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