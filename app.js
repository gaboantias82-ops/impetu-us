(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
    try {
      const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (user) {
        const name = user.first_name || user.username || "Jugador";
        document.getElementById("playerName").textContent = name;
        document.getElementById("playerInitial").textContent = name.charAt(0).toUpperCase();
        document.querySelector(".avatar").textContent = name.charAt(0).toUpperCase();
      }
    } catch (_) {}
  }

  const toast = document.getElementById("toast");
  let toastTimer;
  function notify(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
    if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
  }

  const messages = {
    inicio: "Ya estás en el centro de operaciones.",
    trabajar: "Estás viendo las jornadas de trabajo propuestas.",
    misiones: "Pronto podrás completar misiones y ganar experiencia.",
    negocios: "Tu imperio empresarial se activará en la siguiente fase.",
    mercado: "El mercado compartido estará disponible próximamente.",
    ranking: "La clasificación se habilitará cuando conectemos la base de datos.",
    recompensas: "Las recompensas se publicarán con reglas y condiciones transparentes.",
    perfil: "Tu perfil de jugador está en preparación.",
    energia: "Estás viendo la propuesta visual del sistema de energía."
  };

  const businessView = document.getElementById("businessView");
  const energyView = document.getElementById("energyView");
  const workView = document.getElementById("workView");
  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.action === action));
      if (action === "trabajar") {
        businessView.hidden = true;
        energyView.hidden = true;
        workView.hidden = false;
        workView.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (action === "energia") {
        businessView.hidden = true;
        workView.hidden = true;
        energyView.hidden = false;
        energyView.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (action === "negocios") {
        energyView.hidden = true;
        workView.hidden = true;
        businessView.hidden = false;
        businessView.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (action === "inicio") {
        businessView.hidden = true;
        energyView.hidden = true;
        workView.hidden = true;
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      notify(messages[action] || "Esta sección se está preparando.");
    });
  });

  document.querySelectorAll("[data-work]").forEach(button => {
    button.addEventListener("click", () => {
      notify(button.dataset.work + ": jornada de demostración. Aún no se consume energía ni se entregan monedas.");
    });
  });

  document.querySelectorAll("[data-business]").forEach(button => {
    button.addEventListener("click", () => {
      notify(button.dataset.business + ": propuesta en revisión. Aún no se realizan compras.");
    });
  });

  document.getElementById("profileButton").addEventListener("click", () => notify(messages.perfil));
})();