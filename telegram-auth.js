(() => {
  const status = document.querySelector(".profile-entry-label small");
  const setStatus = (message) => { if (status) status.textContent = message; };
  const telegram = window.Telegram && window.Telegram.WebApp;
  const config = window.IMPETU_SUPABASE_CONFIG;

  if (!telegram || !telegram.initData) {
    setStatus("ABRE DESDE TELEGRAM");
    return;
  }
  if (!config || config.url.includes("TU-PROYECTO") || config.anonKey.includes("TU_SUPABASE")) {
    setStatus("CONEXIÓN PENDIENTE");
    return;
  }
  if (!window.supabase?.createClient) {
    setStatus("FALTA CLIENTE SUPABASE");
    return;
  }

  const supabase = window.supabase.createClient(config.url, config.anonKey);
  let authInFlight = false;
  let authReady = false;
  const run = async () => {
    if (authReady || authInFlight) return;
    authInFlight = true;
    setStatus("VERIFICANDO...");
    try {
    const response = await fetch(config.functionUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": config.anonKey,
        "Authorization": `Bearer ${config.anonKey}`,
      },
      body: JSON.stringify({ initData: telegram.initData }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo verificar Telegram.");

    const { error: sessionError } = await supabase.auth.verifyOtp({
      token_hash: result.token_hash,
      type: "magiclink",
    });
    if (sessionError) throw new Error(sessionError.message);

    const name = result.display_name || "Jugador";
    const telegramId = result.telegram_id;
    const telegramIdNode = document.getElementById("telegramId");
    if (telegramIdNode) telegramIdNode.textContent = telegramId ? String(telegramId) : "NO DISPONIBLE";
    ["playerName", "profileName"].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.textContent = name;
    });
    ["playerInitial", "profileInitial"].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.textContent = name.charAt(0).toUpperCase();
    });
    const balance = document.getElementById("balance");
    if (balance) balance.textContent = String(result.balance_us);
    const profilePhoto = document.getElementById("profilePhoto");
    const fallback = document.getElementById("profileInitial");
    const telegramUser = telegram.initDataUnsafe?.user;
    if (profilePhoto && telegramUser?.photo_url) {
      profilePhoto.src = telegramUser.photo_url;
      profilePhoto.hidden = false;
      if (fallback) fallback.style.visibility = "hidden";
    }
    window.IMPETU_ACCOUNT = {
      playerId: result.player_id, displayName: name, balanceUS: result.balance_us,
      isNewPlayer: result.is_new_player, welcomeCreditUS: result.welcome_credit_us, authenticated: true,
    };
    window.IMPETU_API = async (action, payload = {}, requestId = null) => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) throw new Error("La sesión no está activa. Reabre Ímpetu US desde Telegram.");
      const response = await fetch(config.gameApiUrl, {method:"POST",headers:{"Content-Type":"application/json","apikey":config.anonKey,"Authorization":`Bearer ${accessToken}`},body:JSON.stringify({action,payload,requestId})});
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "No se pudo completar la operación.");
      return body.data;
    };
    window.IMPETU_TREASURY_API = async (action, payload = {}) => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) throw new Error("La sesión no está activa. Reabre Ímpetu US desde Telegram.");
      const response = await fetch(config.url.replace(/\/$/, "") + "/functions/v1/deposit-api", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": config.anonKey, "Authorization": `Bearer ${accessToken}` },
        body: JSON.stringify({ action, ...payload }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || body.reason || "No se pudo completar la operación de tesorería.");
      return body;
    };
    window.IMPETU_ENERGY_API = async (action, payload = {}) => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) throw new Error("La sesión no está activa. Reabre Ímpetu US desde Telegram.");
      const response = await fetch(config.url.replace(/\/$/, "") + "/functions/v1/energy-api", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": config.anonKey, "Authorization": `Bearer ${accessToken}` },
        body: JSON.stringify({ action, ...payload }),
      });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || body.reason || "No se pudo completar la operación de energía.");
      return body;
    };
    window.IMPETU_MOONETIX_LINK = async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionError || !accessToken) throw new Error("La sesión no está activa. Reabre Ímpetu US desde Telegram.");
      const response = await fetch(config.url.replace(/\\/$/, "") + "/functions/v1/moonetix-link", {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": config.anonKey, "Authorization": `Bearer ${accessToken}` },
        body: "{}",
      });
      const body = await response.json();
      if (!response.ok || !body.ok) {
        const error = new Error(body.error || "Las ofertas todavía no están disponibles.");
        error.status = response.status;
        throw error;
      }
      return body.url;
    };
    document.getElementById("moonetixOfferwallButton")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const statusNode = document.getElementById("moonetixOfferwallStatus");
      if (button.disabled) return;
      button.disabled = true;
      if (statusNode) statusNode.textContent = "Comprobando disponibilidad segura…";
      try {
        const offerwallUrl = await window.IMPETU_MOONETIX_LINK();
        if (telegram.openLink) telegram.openLink(offerwallUrl);
        else window.open(offerwallUrl, "_blank", "noopener,noreferrer");
        if (statusNode) statusNode.textContent = "Abriendo el centro de ofertas…";
      } catch (error) {
        if (error.status === 423 || error.status === 503) {
          if (statusNode) statusNode.textContent = "Moonetix está aprobado, pero las ofertas siguen en preparación. No se ha acreditado ni descontado nada.";
        } else {
          if (statusNode) statusNode.textContent = error.message || "No se pudo comprobar la conexión.";
        }
      } finally {
        button.disabled = false;
      }
    });
    authReady = true;
    setStatus("CUENTA VERIFICADA");
    window.dispatchEvent(new Event("impetu:account-ready"));
    if (telegram.HapticFeedback) telegram.HapticFeedback.notificationOccurred("success");
    } finally {
      authInFlight = false;
    }
  };

  const handleAuthError = (error) => {
    console.error("Ímpetu Telegram registration:", error);
    setStatus(/expiró|expirada/i.test(error?.message || "") ? "VUELVE A ABRIR EL JUEGO" : "ERROR · TOCA PERFIL PARA REINTENTAR");
  };
  document.getElementById("profileButton")?.addEventListener("click", () => {
    if (!authReady && !authInFlight) run().catch(handleAuthError);
  });
  run().catch(handleAuthError);
})();
