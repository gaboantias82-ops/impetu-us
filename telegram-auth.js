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
  const run = async () => {
    setStatus("VERIFICANDO...");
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
      email: result.email,
      token: result.token_hash,
      type: "magiclink",
    });
    if (sessionError) throw new Error(sessionError.message);

    const name = result.display_name || "Jugador";
    const telegramId = telegram.initDataUnsafe?.user?.id;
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
      playerId: result.player_id,
      displayName: name,
      balanceUS: result.balance_us,
      isNewPlayer: result.is_new_player,
      welcomeCreditUS: result.welcome_credit_us,
      authenticated: true,
    };
    setStatus("CUENTA VERIFICADA");
    if (telegram.HapticFeedback) telegram.HapticFeedback.notificationOccurred("success");
  };

  run().catch((error) => {
    console.error("Ímpetu Telegram registration:", error);
    setStatus("ERROR DE CONEXIÓN");
  });
})();
