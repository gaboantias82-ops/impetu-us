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
  document.querySelectorAll("[data-work]").forEach(button=>button.addEventListener("click",()=>{const preview=document.getElementById("workPreview");const title=document.getElementById("workPreviewTitle");const description=document.getElementById("workPreviewText");document.querySelectorAll(".work-card").forEach(card=>card.classList.remove("is-selected"));button.closest(".work-card").classList.add("is-selected");title.textContent=button.dataset.work;description.textContent="Conoce las actividades de esta jornada y el proceso previsto antes de comenzar. La ejecución real se habilitará cuando conectemos el servidor del juego.";preview.hidden=false;preview.scrollIntoView({behavior:"smooth",block:"nearest"});notify(button.dataset.work+": vista previa demostrativa. No se consume energía ni se entregan monedas.");}));
  document.querySelectorAll("[data-business]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.business+": propuesta en revisión. Aún no se realizan compras.")));
  document.querySelectorAll("[data-mission]").forEach(button=>button.addEventListener("click",()=>notify(button.dataset.mission+": misión de demostración. Todavía no se registra progreso ni se entregan premios.")));
  document.querySelectorAll("[data-reward]").forEach(button=>button.addEventListener("click",()=>notify("Esta campaña solo podrá activarse cuando su presupuesto esté confirmado y reservado.")));
  document.querySelectorAll("[data-membership]").forEach(button=>button.addEventListener("click",()=>notify("VIP "+button.dataset.membership+": la compra desde la web estará disponible cuando conectemos el proveedor de pagos. No se ha realizado ningún cobro.")));
  document.getElementById("profileButton").addEventListener("click",()=>navigate("perfil"));
  // La pestaña activa y el contenido se actualizan juntos para mantener cada sección independiente.
})();