(() => {
  const key = "impetu_open_cycle_diag_v1";
  let previous = "sin registro";
  let count = 1;
  try {
    const old = JSON.parse(localStorage.getItem(key) || "null");
    if (old) {
      previous = old.phase || "sin registro";
      count = Number(old.count || 0) + 1;
    }
  } catch (_) {}
  const banner = document.createElement("div");
  banner.id = "impetu-cycle-diagnostic";
  banner.style.cssText = "position:fixed;z-index:2147483647;top:8px;left:8px;right:8px;padding:10px;background:#21152f;color:white;border:2px solid #d6b45b;border-radius:10px;font:600 12px/1.45 system-ui,sans-serif;overflow-wrap:anywhere;box-shadow:0 3px 14px rgba(0,0,0,.35)";
  const mount = () => { if (!document.getElementById(banner.id) && document.body) document.body.appendChild(banner); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true}); else mount();
  let currentPhase = "documento cargado";
  let lifecycleEvent = "sin evento";
  const startupKey = "impetu_startup_diag_v1";
  let startupPrevious = null;
  try { startupPrevious = JSON.parse(localStorage.getItem(startupKey) || "null"); } catch (_) {}
  let startupPhase = window.__IMPETU_STARTUP_PENDING__ || startupPrevious?.phase || "esperando app.js";
  const startupStartedAt = performance.now ? performance.now() : Date.now();
  const paint = () => {
    banner.textContent = "PRUEBA " + count + " · ACTUAL: " + currentPhase + " · ARRANQUE: " + startupPhase + " · CICLO: " + lifecycleEvent;
  };
  window.__IMPETU_DIAG_BANNER__ = (phase) => { currentPhase = phase; paint(); };
  window.__IMPETU_DIAG_LIFECYCLE__ = (eventName) => { lifecycleEvent = eventName; paint(); };
  window.__IMPETU_DIAG_STARTUP__ = (phase) => {
    startupPhase = String(phase).slice(0, 70);
    try {
      localStorage.setItem(startupKey, JSON.stringify({ attempt: count, phase: startupPhase, elapsedMs: Math.round((performance.now ? performance.now() : Date.now()) - startupStartedAt), at: Date.now() }));
    } catch (_) {}
    console.info("[ÍMPETU arranque]", count, startupPhase);
    paint();
  };
  window.__IMPETU_DIAG_STARTUP__(startupPhase);
  paint();
  window.addEventListener("load", () => {
    const entries = performance.getEntriesByType ? performance.getEntriesByType("resource") : [];
    const slowest = entries.slice().sort((a,b)=>b.duration-a.duration).slice(0,5).map(x=>({name:String(x.name).split("/").slice(-1)[0].slice(0,48),duration:Math.round(x.duration)}));
    try { localStorage.setItem("impetu_startup_resources_v1", JSON.stringify({attempt:count,resourceCount:entries.length,slowest,at:Date.now()})); } catch (_) {}
    window.__IMPETU_DIAG_STARTUP__("recursos cargados · " + entries.length);
  }, {once:true});
  window.addEventListener("error", () => window.__IMPETU_DIAG_BANNER__("error de JavaScript"));
  window.addEventListener("unhandledrejection", () => window.__IMPETU_DIAG_BANNER__("promesa rechazada"));
  window.addEventListener("pagehide", () => window.__IMPETU_DIAG_LIFECYCLE__("pagehide recibido"));
  window.addEventListener("pageshow", (event) => window.__IMPETU_DIAG_LIFECYCLE__(event.persisted ? "pageshow restaurado desde caché" : "pageshow inicial"));
})();

(() => {
  const status = document.querySelector(".profile-entry-label small");
  const setStatus = (message) => { if (status) status.textContent = message; };
  const telegram = window.Telegram && window.Telegram.WebApp;
  const config = window.IMPETU_SUPABASE_CONFIG;

  // Diagnóstico temporal del ciclo de apertura: no guarda datos personales ni tokens.
  const diagnosticKey = "impetu_open_cycle_diag_v1";
  let diagnostic = { count: 0, previous: "sin registro", phase: "inicio" };
  try {
    const prior = JSON.parse(localStorage.getItem(diagnosticKey) || "null");
    if (prior && typeof prior === "object") diagnostic = { ...diagnostic, ...prior, previous: prior.phase || "sin registro" };
    diagnostic.count = Number(diagnostic.count || 0) + 1;
    diagnostic.phase = "documento cargado";
    diagnostic.updatedAt = Date.now();
    localStorage.setItem(diagnosticKey, JSON.stringify(diagnostic));
  } catch (_) {}
  const diagnosticPrefix = "PRUEBA " + diagnostic.count + " · ANTERIOR: " + diagnostic.previous + " · ";
  const markDiagnostic = (phase) => {
    diagnostic.phase = phase;
    diagnostic.updatedAt = Date.now();
    try { localStorage.setItem(diagnosticKey, JSON.stringify(diagnostic)); } catch (_) {}
    window.__IMPETU_DIAG_BANNER__?.(phase);
    console.info("[ÍMPETU ciclo]", diagnostic.count, phase);
  };
  const markLifecycle = (eventName) => {
    try {
      const current = JSON.parse(localStorage.getItem(diagnosticKey) || "{}");
      current.lifecycle = eventName;
      current.lifecycleAt = Date.now();
      localStorage.setItem(diagnosticKey, JSON.stringify(current));
    } catch (_) {}
    window.__IMPETU_DIAG_LIFECYCLE__?.(eventName);
    console.info("[ÍMPETU ciclo]", diagnostic.count, "CICLO", eventName);
  };
  const nativeSetStatus = setStatus;
  const setStatusWithDiagnostic = (message) => nativeSetStatus(diagnosticPrefix + message);
  markDiagnostic("telegram-auth iniciado");
  window.__IMPETU_DIAG_STARTUP__?.("telegram-auth iniciado");
  window.addEventListener("pagehide", () => markLifecycle("pagehide recibido"));
  window.addEventListener("pageshow", (event) => markLifecycle(event.persisted ? "pageshow restaurado desde caché" : "pageshow inicial"));
  window.addEventListener("error", () => markDiagnostic("error de JavaScript"));
  window.addEventListener("unhandledrejection", () => markDiagnostic("promesa rechazada"));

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
    markDiagnostic("verificación Telegram iniciada");
    setStatusWithDiagnostic("VERIFICANDO...");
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
    markDiagnostic("respuesta de verificación recibida");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo verificar Telegram.");

    markDiagnostic("OTP de Supabase iniciado");
    const { error: sessionError } = await supabase.auth.verifyOtp({
      token_hash: result.token_hash,
      type: "magiclink",
    });
    if (sessionError) throw new Error(sessionError.message);

    markDiagnostic("sesión Supabase verificada");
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
    authReady = true;
    markDiagnostic("cuenta lista y API preparada");
    setStatusWithDiagnostic("CUENTA VERIFICADA");
    window.dispatchEvent(new Event("impetu:account-ready"));
    if (telegram.HapticFeedback) telegram.HapticFeedback.notificationOccurred("success");
    } finally {
      authInFlight = false;
    }
  };

  const handleAuthError = (error) => {
    console.error("Ímpetu Telegram registration:", error);
    markDiagnostic("error autenticando: " + String(error?.message || "sin detalle").slice(0, 80));
    setStatusWithDiagnostic(/expiró|expirada/i.test(error?.message || "") ? "VUELVE A ABRIR EL JUEGO" : "ERROR · TOCA PERFIL PARA REINTENTAR");
  };
  document.getElementById("profileButton")?.addEventListener("click", () => {
    if (!authReady && !authInFlight) run().catch(handleAuthError);
  });
  run().catch(handleAuthError);
})();
