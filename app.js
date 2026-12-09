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
    if(action==="negocios")renderDemo();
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
  let demo={balance:500,energy:100,completed:[],history:[],xp:0,streak:0,bestStreak:0,bestScore:0,badges:[],lastWorkDate:"",dailyDate:"",dailyDone:false,empireOwned:{},empireLastClaim:Date.now()};
  try { const saved=JSON.parse(localStorage.getItem(demoKey)||"null"); if(saved && typeof saved.balance==="number" && typeof saved.energy==="number"){demo={...demo,...saved};} } catch(_){}
  let selectedJob=null, selectedTask=null, running=false, remaining=15, workInterval=null, targetTimeout=null, hits=0, gameErrors=0, gameStartedAt=0, gameCombo=0, gameBestCombo=0;
  const empireCatalog=[{"id":"foodcart","name":"Puesto gastronómico","price":180,"income":8},{"id":"delivery","name":"Mensajería express","price":250,"income":10},{"id":"cafe","name":"Cafetería urbana","price":300,"income":15},{"id":"garage","name":"Taller mecánico","price":450,"income":24},{"id":"studio","name":"Agencia digital","price":600,"income":32},{"id":"gym","name":"Gimnasio premium","price":800,"income":42},{"id":"fashion","name":"Marca de moda","price":1000,"income":55},{"id":"restaurant","name":"Restaurante de lujo","price":1300,"income":70},{"id":"realty","name":"Inmobiliaria","price":1700,"income":90},{"id":"tech","name":"Laboratorio tecnológico","price":2200,"income":115},{"id":"hotel","name":"Hotel boutique","price":2800,"income":145},{"id":"tower","name":"Torre corporativa","price":3500,"income":180}];
  if(!demo.empireOwned||typeof demo.empireOwned!=="object")demo.empireOwned={};
  if(!Number.isFinite(demo.empireLastClaim))demo.empireLastClaim=Date.now();
  function empireTotals(){
    const owned=empireCatalog.filter(b=>(demo.empireOwned[b.id]||0)>0);
    const income=owned.reduce((sum,b)=>sum+b.income*(demo.empireOwned[b.id]||0),0);
    const elapsed=Math.max(0,Math.min(86400000,Date.now()-demo.empireLastClaim));
    return {owned,income,pending:Math.floor(income*elapsed/3600000)};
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
    });
  }

  const specialCatalog={sky:{name:"Torre del Horizonte",price:1800},mall:{name:"Centro Comercial",price:1200},airport:{name:"Aeropuerto Ímpetu",price:3000},lab:{name:"Complejo Tecnológico",price:2500}};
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
    const missionDefs=[{id:"first",done:owned.length>=1,progress:owned.length?100:0},{id:"district",done:owned.length>=3,progress:Math.min(100,owned.length/3*100)},{id:"innovation",done:(demo.empireOwned.tech||0)>0,progress:(demo.empireOwned.tech||0)>0?100:0}];
    missionDefs.forEach(m=>{const progress=byId("mission"+m.id[0].toUpperCase()+m.id.slice(1)+"Progress"),button=document.querySelector('[data-claim-mission="'+m.id+'"]'),claimed=!!demo.empireMissions[m.id];if(progress)progress.style.width=m.progress+"%";if(button){button.disabled=!m.done||claimed;button.textContent=claimed?"COMPLETADA":m.done?"RECLAMAR":"BLOQUEADA";}});
    Object.entries(specialCatalog).forEach(([id,b])=>{const ownedSpecial=!!demo.specialOwned[id],button=document.querySelector('[data-special-buy="'+id+'"]'),state=byId("specialState"+id[0].toUpperCase()+id.slice(1));if(button){button.disabled=ownedSpecial;button.textContent=ownedSpecial?"CONSTRUIDO ✓":"CONSTRUIR · "+b.price.toLocaleString("es-ES")+" US";}if(state)state.textContent=ownedSpecial?"CONSTRUCCIÓN COMPLETADA":"PROYECTO DISPONIBLE";});
    const eventCount=owned.length, eventDone=!!demo.expansionEventClaimed;
    if(byId("eventProgress"))byId("eventProgress").style.width=Math.min(100,eventCount/2*100)+"%";
    if(byId("eventProgressText"))byId("eventProgressText").textContent=Math.min(2,eventCount)+" / 2 negocios";
    if(byId("eventClaim")){byId("eventClaim").disabled=eventCount<2||eventDone;byId("eventClaim").textContent=eventDone?"RECOMPENSA RECLAMADA":"RECLAMAR +120 US";}
    if(byId("eventStatus"))byId("eventStatus").textContent=eventDone?"Evento completado en este perfil local.":eventCount>=2?"¡Objetivo cumplido! Ya puedes reclamar.":"Adquiere 2 negocios para desbloquear la recompensa.";
    if(byId("allianceStatus"))byId("allianceStatus").textContent=demo.localAlliance?"ALIANZA LOCAL: "+demo.localAlliance:"SIN ALIANZA";
    if(byId("allianceCreate")){byId("allianceCreate").disabled=!!demo.localAlliance;byId("allianceCreate").textContent=demo.localAlliance?"ALIANZA CREADA ✓":"CREAR ALIANZA DE PRUEBA";}
  }
  function handleEmpireAction(action,id){
    const b=empireCatalog.find(item=>item.id===id);if(!b)return;
    const level=demo.empireOwned[id]||0;
    if(action==="buy"&&level===0){
      if(demo.balance<b.price){notify("Te faltan "+(b.price-demo.balance)+" US ficticios para adquirir este negocio.");return;}
      demo.balance-=b.price;demo.empireOwned[id]=1;notify("¡"+b.name+" ahora forma parte de tu imperio!");
    }else if(action==="upgrade"&&level>0&&level<5){
      const cost=Math.round(b.price*(.55+level*.3));
      if(demo.balance<cost){notify("Te faltan "+(cost-demo.balance)+" US ficticios para mejorar este negocio.");return;}
      demo.balance-=cost;demo.empireOwned[id]=level+1;notify(b.name+" mejorado al nivel "+(level+1)+".");
    }
    saveDemo();renderDemo();
  }
  const byId=id=>document.getElementById(id);
  function saveDemo(){try{localStorage.setItem(demoKey,JSON.stringify(demo));}catch(_){}}
  const marketCatalog={crown:{name:"Corona del Fundador",price:320,icon:"♛",rarity:"LEGENDARIO"},crystal:{name:"Cristal de Energía",price:180,icon:"◈",rarity:"ÉPICO"},emblem:{name:"Emblema Ímpetu",price:95,icon:"⬡",rarity:"RARO"},token:{name:"Ficha de Coleccionista",price:45,icon:"✧",rarity:"COMÚN"}};
  if(!demo.marketInventory||typeof demo.marketInventory!=="object")demo.marketInventory={};
  function renderMarket(){
    const inventory=demo.marketInventory||{},count=Object.values(inventory).reduce((sum,n)=>sum+(Number(n)||0),0);
    if(byId("marketBalance"))byId("marketBalance").textContent=String(demo.balance);
    if(byId("marketInventoryCount"))byId("marketInventoryCount").textContent=String(count);
    document.querySelectorAll("[data-market-buy]").forEach(button=>{const item=marketCatalog[button.dataset.marketBuy];if(!item)return;const owned=Number(inventory[button.dataset.marketBuy])||0;button.disabled=owned>0;button.textContent=owned>0?"ADQUIRIDO ✓":"ADQUIRIR ↗";});
    const list=byId("marketInventory");if(!list)return;
    const entries=Object.entries(marketCatalog).filter(([id])=>(Number(inventory[id])||0)>0);
    list.innerHTML=entries.length?entries.map(([id,item])=>'<div class="market-inventory-item"><span class="market-inventory-icon">'+item.icon+'</span><div><strong>'+item.name+'</strong><small>'+item.rarity+' · COLECCIÓN ÍMPETU</small></div><b>×'+(Number(inventory[id])||0)+'</b></div>').join(""):'<div class="market-inventory-empty">Aún no tienes artículos. Elige una pieza de la vitrina para comenzar.</div>';
  }
  document.querySelectorAll("[data-market-buy]").forEach(button=>button.addEventListener("click",()=>{
    const id=button.dataset.marketBuy,item=marketCatalog[id];if(!item)return;
    if((Number(demo.marketInventory[id])||0)>0){notify("Este artículo ya está en tu colección.");return;}
    if(demo.balance<item.price){notify("Te faltan "+(item.price-demo.balance)+" US ficticios para adquirirlo.");return;}
    demo.balance-=item.price;demo.marketInventory[id]=(Number(demo.marketInventory[id])||0)+1;saveDemo();renderDemo();notify("¡"+item.name+" añadido a tu colección!");
  }));
  function renderDemo(){
    syncDaily();
    if(byId("balance")) byId("balance").textContent=String(demo.balance);
    if(byId("workEnergyValue")) byId("workEnergyValue").textContent=String(demo.energy);
    if(byId("workCompletedCount")) byId("workCompletedCount").textContent=demo.completed.length+" COMPLETADAS";
    const level=Math.floor((demo.xp||0)/100)+1, levelXp=(demo.xp||0)%100, rank=level<4?"PRINCIPIANTE":level<8?"AVANZADO":"MAESTRO";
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
    if(byId("workTestLogBody")) byId("workTestLogBody").innerHTML=demo.history.length?demo.history.slice().reverse().slice(0,6).map(x=>'<div class="work-log-entry"><span>✓</span><div><strong>'+escapeText(x.task)+'</strong><small>'+escapeText(x.job)+' · '+escapeText(x.when)+' · '+(x.accuracy??"—")+'% precisión · '+(x.elapsed??"—")+' s · +'+(x.xp??0)+' XP</small></div><b>+'+x.reward+' US</b></div>').join(""):"Aún no has completado ninguna jornada de prueba.";
    document.querySelectorAll(".work-card").forEach(card=>{const button=card.querySelector("[data-work]");if(button)button.disabled=running;});
    const start=byId("startWorkButton"); if(start){start.disabled=running||!selectedTask||!selectedJob||demo.energy<workCatalog[selectedJob].energy;start.textContent=running?"RETO EN CURSO…":(!selectedTask?"ELIGE UNA ACTIVIDAD":(demo.energy<workCatalog[selectedJob].energy?"ENERGÍA INSUFICIENTE":"INICIAR MINIJUEGO ↗"));}
    if(byId("workTimer")) byId("workTimer").textContent=running?remaining+" s":(gameTimers[gameMode]||20)+" s";
    if(byId("arcadeEnergy")) byId("arcadeEnergy").textContent=selectedJob?workCatalog[selectedJob].energy:"—";
    if(byId("arcadeReward")) byId("arcadeReward").textContent=selectedJob?"+"+workCatalog[selectedJob].reward+" US":"—";
    renderEmpire();
    renderMarket();
  }
  const badgeCatalog=[
    {id:"first",icon:"🏅",name:"Primera victoria"},
    {id:"five",icon:"⚒️",name:"Constancia"},
    {id:"streak3",icon:"🔥",name:"En racha"},
    {id:"precision",icon:"🎯",name:"Precisión"},
    {id:"daily",icon:"🌟",name:"Desafío diario"},
    {id:"expert",icon:"👑",name:"Maestría experta"},
    {id:"record",icon:"🏆",name:"Récord personal"}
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
    byId("workPreviewText").textContent="Selecciona una actividad concreta. Después podrás iniciar una jornada de prueba y observar su progreso.";
    byId("workTaskPicker").innerHTML=config.tasks.map((task,i)=>'<button type="button" class="work-task-choice" data-task-index="'+i+'"><span>0'+(i+1)+'</span>'+escapeText(task)+'<b>SELECCIONAR ↗</b></button>').join("");
    byId("arcadeMessage").textContent="PREPARA TU ESTRATEGIA";
    gameMode=job==="Trabajo básico"?"basic":job==="Trabajo profesional"?"pro":"expert";gameId=gameByTask[config.tasks[0]];renderReadyGame();
    byId("arcadeScore").textContent="0 / "+(job==="Trabajo básico"?6:job==="Trabajo profesional"?4:3)+" OBJETIVOS";
    byId("arcadeTimer").textContent=String(gameTimers[gameMode]);
    byId("arcadeProgress").style.width="0%";
    byId("workEnergyCost").textContent=config.energy+" puntos";
    byId("workReward").textContent="+"+config.reward+" US";
    byId("workPreviewFoot").textContent="Minijuego de prueba local. Los US son ficticios y no representan dinero real ni retirables.";
    preview.hidden=false;
    const workView=byId("workView");
    const energyPanel=workView?.querySelector(".work-status");
    if(energyPanel&&energyPanel.previousElementSibling!==preview)energyPanel.before(preview);
    renderDemo();
    preview.scrollIntoView({behavior:"smooth",block:"start"});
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
  function finishWork(){
    clearInterval(workInterval);workInterval=null;running=false;
    const config=workCatalog[selectedJob];demo.energy=Math.max(0,demo.energy-config.energy);demo.balance+=config.reward;
    const record={job:selectedJob,task:selectedTask,reward:config.reward,when:new Date().toLocaleString("es-ES")};
    demo.completed.push(record);demo.history.push(record);saveDemo();
    byId("workPreviewFoot").textContent="Resultado local de prueba: +"+config.reward+" US ficticios. No representan dinero real, no se transfieren y no se pueden retirar.";
    notify("Jornada completada: +"+config.reward+" US de prueba. Energía restante: "+demo.energy+".");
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
  function finishArcade(success){
    clearInterval(workInterval);clearTimeout(targetTimeout);workInterval=null;targetTimeout=null;running=false;
    if(success){
      const config=workCatalog[selectedJob];
      const elapsed=Math.max(1,Math.round((Date.now()-gameStartedAt)/1000));
      const accuracy=Math.max(0,Math.round(100*gameTotal/(gameTotal+gameErrors)));
      const speedBonus=remaining>=Math.ceil(gameTimers[gameMode]*0.5)?10:0;
      const comboBonus=Math.min(20,gameBestCombo*2);
      const xpEarned=(gameMode==="basic"?20:gameMode==="pro"?35:50)+Math.round(accuracy/10)+speedBonus+comboBonus;
      const today=localDateKey(),yesterday=localDateKey(new Date(Date.now()-86400000));
      demo.streak=demo.lastWorkDate===yesterday?(demo.streak||0)+1:demo.lastWorkDate===today?(demo.streak||1):1;
      demo.lastWorkDate=today;demo.bestStreak=Math.max(demo.bestStreak||0,demo.streak);
      demo.xp=(demo.xp||0)+xpEarned;
      demo.energy=Math.max(0,demo.energy-config.energy);demo.balance+=config.reward;
      const dailyBonus=selectedTask===getDailyTask()&&!demo.dailyDone;
      if(dailyBonus){demo.dailyDone=true;demo.xp+=25;awardBadge("daily");}
      const record={job:selectedJob,task:selectedTask,reward:config.reward,xp:xpEarned+(dailyBonus?25:0),accuracy,elapsed,errors:gameErrors,combo:gameBestCombo,score:Math.max(0,Math.round(accuracy*0.8+Math.max(0,remaining)*2+gameBestCombo*3)),when:new Date().toLocaleString("es-ES")};
      const newRecord=record.score>(demo.bestScore||0);if(newRecord)demo.bestScore=record.score;
      demo.completed.push(record);demo.history.push(record);
      if(demo.completed.length>=1)awardBadge("first");
      if(demo.completed.length>=5)awardBadge("five");
      if(demo.streak>=3)awardBadge("streak3");
      if(accuracy>=90)awardBadge("precision");
      if(gameMode==="expert")awardBadge("expert");
      if(newRecord)awardBadge("record");
      saveDemo();
      byId("arcadeMessage").textContent="¡RETO SUPERADO! +"+config.reward+" US · +"+record.xp+" XP";
      byId("workPreviewFoot").textContent="RESULTADO · "+record.score+" PUNTOS · "+accuracy+"% PRECISIÓN · "+elapsed+" s · "+gameErrors+" ERRORES · MEJOR COMBO x"+gameBestCombo+" · +"+record.xp+" XP"+(dailyBonus?" · BONO DIARIO +25 XP":"")+". US de demostración local, no dinero real ni retirables.";
      notify("¡Victoria! +"+config.reward+" US de prueba y +"+record.xp+" XP. Racha: "+demo.streak+".");
    }else{
      byId("arcadeMessage").textContent="TIEMPO AGOTADO · INTÉNTALO OTRA VEZ";
      byId("workPreviewFoot").textContent="RETO NO SUPERADO · "+gameErrors+" errores · "+Math.max(0,Math.round((Date.now()-gameStartedAt)/1000))+" s. No se descontó energía ni se añadieron recompensas.";
      notify("Se acabó el tiempo. No se añadieron US ni XP y conservas tu energía.");
    }
    renderDemo();
  }
  byId("startWorkButton")?.addEventListener("click",()=>{
    if(running||!selectedJob||!selectedTask)return;
    const config=workCatalog[selectedJob];if(demo.energy<config.energy){notify("No tienes energía suficiente para este reto.");return;}
    syncDaily();gameErrors=0;gameCombo=0;gameBestCombo=0;if(byId("arcadeCombo"))byId("arcadeCombo").textContent="COMBO x0";gameStartedAt=Date.now();running=true;const level=Math.floor((demo.xp||0)/100)+1;remaining=Math.max(12,gameTimers[gameMode]-Math.min(8,level-1));initGame();
    byId("arcadeMessage").textContent="¡A JUGAR! COMPLETA EL OBJETIVO";
    renderDemo();
    byId("workPreview")?.scrollIntoView({behavior:"smooth",block:"start"});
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
    demo={balance:500,energy:100,completed:[],history:[],xp:0,streak:0,bestStreak:0,bestScore:0,badges:[],lastWorkDate:"",dailyDate:localDateKey(),dailyDone:false};saveDemo();selectedJob=null;selectedTask=null;
    document.querySelectorAll(".work-card").forEach(card=>card.classList.remove("is-selected"));
    byId("workPreview").hidden=true;notify("Prueba reiniciada. Saldo y energía de demostración restaurados.");renderDemo();
  });
  renderDemo();
  byId("businessGrid")?.addEventListener("click",event=>{
    const button=event.target.closest("[data-empire-action]");if(!button||button.disabled)return;
    handleEmpireAction(button.dataset.empireAction,button.dataset.empireId);
  });

  byId("empireCity")?.addEventListener("click",event=>{const btn=event.target.closest("[data-city-business]");if(!btn)return;const id=btn.dataset.cityBusiness;const card=byId("businessGrid")?.querySelector('[data-empire-card="'+id+'"]');if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.add("city-highlight");setTimeout(()=>card.classList.remove("city-highlight"),1400);}});
  document.querySelectorAll("[data-special-buy]").forEach(button=>button.addEventListener("click",()=>{const id=button.dataset.specialBuy,b=specialCatalog[id];if(!b||demo.specialOwned[id])return;if(demo.balance<b.price){notify("Te faltan "+(b.price-demo.balance)+" US ficticios para construir.");return;}demo.balance-=b.price;demo.specialOwned[id]=true;saveDemo();renderDemo();notify("¡"+b.name+" ya forma parte de tu ciudad!");}));
  document.querySelectorAll("[data-claim-mission]").forEach(button=>button.addEventListener("click",()=>{const id=button.dataset.claimMission,rewards={first:80,district:180,innovation:250},owned=empireTotals().owned,ready=id==="first"?owned.length>=1:id==="district"?owned.length>=3:(demo.empireOwned.tech||0)>0;if(!ready||demo.empireMissions[id])return;demo.empireMissions[id]=true;demo.balance+=rewards[id];saveDemo();renderDemo();notify("Misión completada: +"+rewards[id]+" US de demostración.");}));
  byId("allianceCreate")?.addEventListener("click",()=>{if(demo.localAlliance)return;demo.localAlliance="PIONEROS ÍMPETU";saveDemo();renderDemo();notify("Insignia de alianza local creada. La función multijugador llegará al conectar cuentas y servidor.");});
  byId("eventClaim")?.addEventListener("click",()=>{if(demo.expansionEventClaimed||empireTotals().owned.length<2)return;demo.expansionEventClaimed=true;demo.balance+=120;saveDemo();renderDemo();notify("Evento completado: +120 US de demostración.");});

    byId("empireCollectButton")?.addEventListener("click",()=>{
    const totals=empireTotals();if(totals.pending<1){notify("Aún no hay ingresos completos para cobrar.");return;}
    demo.balance+=totals.pending;demo.empireLastClaim=Date.now();saveDemo();renderDemo();notify("Has cobrado "+totals.pending+" US ficticios de tus empresas.");
  });
  document.querySelectorAll("[data-mission]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.mission+": misión de demostración. Todavía no se registra progreso ni se entregan premios.")));
  document.querySelectorAll("[data-reward]").forEach(button=>button.addEventListener("click",()=>notify("Esta campaña solo podrá activarse cuando su presupuesto esté confirmado y reservado.")));
  document.querySelectorAll("[data-membership]").forEach(button=>button.addEventListener("click",()=>notify("VIP "+button.dataset.membership+": la compra desde la web estará disponible cuando conectemos el proveedor de pagos. No se ha realizado ningún cobro.")));
  document.getElementById("profileButton").addEventListener("click",()=>navigate("perfil"));
  // La pestaña activa y el contenido se actualizan juntos para mantener cada sección independiente.
})();