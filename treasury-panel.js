(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const config = window.IMPETU_SUPABASE_CONFIG;
  const supabaseLib = window.supabase;
  const state = { client: null, session: null, summary: null, busy: false };
  const money = (v) => Number(v || 0).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  const date = (v) => v ? new Date(v).toLocaleString("es-ES") : "—";
  const text = (node, value) => { if (node) node.textContent = value == null ? "" : String(value); };
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = String(value);
    return node;
  };
  const showMessage = (message, error = false) => {
    const node = $("globalMessage");
    node.hidden = !message;
    node.textContent = message || "";
    node.style.borderColor = error ? "#9c4558" : "#755a31";
    node.style.color = error ? "#ffc2ca" : "#f6dda0";
  };
  const getSession = async () => {
    const { data, error } = await state.client.auth.getSession();
    if (error) throw error;
    state.session = data.session;
    return state.session;
  };
  const api = async (action, payload = {}) => {
    const session = await getSession();
    if (!session?.access_token) throw new Error("La sesión expiró. Inicia sesión de nuevo.");
    const response = await fetch(config.url.replace(/\/$/, "") + "/functions/v1/deposit-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.anonKey, Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ action, ...payload })
    });
    let body = {};
    try { body = await response.json(); } catch (_) {}
    if (!response.ok || !body.ok) throw new Error(body.error || "No se pudo completar la operación.");
    return body;
  };
  const energyApi = async (action, payload = {}) => {
    const session = await getSession();
    if (!session?.access_token) throw new Error("La sesión expiró. Inicia sesión de nuevo.");
    const response = await fetch(config.url.replace(/\\/$/, "") + "/functions/v1/energy-api", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.anonKey, Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ action, ...payload })
    });
    let body = {};
    try { body = await response.json(); } catch (_) {}
    if (!response.ok || !body.ok) throw new Error(body.error || "No se pudo completar la operación de energía.");
    return body;
  };
  const diagnostic = async () => {
    const session = await getSession();
    if (!session?.access_token) throw new Error("Inicia sesión para ejecutar el diagnóstico.");
    const response = await fetch(config.url.replace(/\/$/, "") + "/functions/v1/treasury-diagnostics", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.anonKey, Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ action: "diagnostics" })
    });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(body.error || "No se pudo ejecutar el diagnóstico.");
    return body.diagnostics;
  };
  const playerName = (row) => {
    const p = Array.isArray(row.players) ? row.players[0] : row.players;
    return p?.display_name || (p?.username ? "@" + p.username : null) || (p?.telegram_id ? "Telegram " + p.telegram_id : null) || "Jugador";
  };
  const button = (label, className, onClick) => {
    const node = element("button", className, label);
    node.type = "button";
    node.addEventListener("click", onClick);
    return node;
  };
  const detail = (label, value, code = false) => {
    const box = element("div", "detail");
    box.append(element("small", "", label), element(code ? "code" : "b", "", value));
    return box;
  };
  const setBusy = (node, value) => { if (node) node.disabled = !!value; };
  async function runOperation(node, message, action) {
    if (state.busy) return;
    state.busy = true;
    setBusy(node, true);
    showMessage(message);
    try { await action(); await loadAll(); showMessage("Operación completada y registrada."); }
    catch (error) { showMessage(error.message || "No se pudo completar la operación.", true); }
    finally { state.busy = false; setBusy(node, false); }
  }
  function renderDeposits(rows) {
    const host = $("depositList");
    host.replaceChildren();
    if (!rows?.length) { host.append(element("div", "empty", "No hay depósitos pendientes de revisión.")); return; }
    rows.forEach((row) => {
      const card = element("article", "operation");
      const head = element("div", "operation-head");
      const title = element("div");
      title.append(element("h3", "", playerName(row)), element("p", "", "Solicitud creada: " + date(row.created_at)), element("span", "pill", "BEP20 · PENDIENTE"));
      head.append(title, element("strong", "amount", money(row.amount_usdt) + " USDT"));
      card.append(head);
      const details = element("div", "details");
      details.append(detail("TXID", row.tx_hash || "—", true), detail("ID SOLICITUD", row.id), detail("JUGADOR", row.player_id));
      card.append(details);
      const actions = element("div", "operation-actions");
      const verify = button("Verificar TXID", "", (ev) => runOperation(ev.currentTarget, "Consultando BNB Smart Chain…", async () => {
        const result = await api("deposit_verify", { depositId: row.id });
        const evidence = result.evidence || {};
        showMessage("TXID verificado · " + Number(evidence.confirmations || 0) + " confirmaciones. Aún no se acreditó saldo.");
      }));
      const approve = button("Verificar y acreditar", "approve", (ev) => {
        if (!confirm("¿Confirmas aprobar este depósito? El servidor volverá a verificar el TXID y solo entonces acreditará el saldo USDT.")) return;
        runOperation(ev.currentTarget, "Verificando y registrando la acreditación…", async () => {
          await api("deposit_review", { depositId: row.id, approve: true, note: "Aprobado desde el panel de Tesorería." });
        });
      });
      const reject = button("Rechazar", "reject", (ev) => {
        if (!confirm("¿Rechazar esta solicitud de depósito? No se acreditará saldo.")) return;
        runOperation(ev.currentTarget, "Registrando rechazo…", async () => {
          await api("deposit_review", { depositId: row.id, approve: false, note: "Rechazado desde el panel de Tesorería." });
        });
      });
      actions.append(verify, approve, reject);
      card.append(actions);
      host.append(card);
    });
  }
  function renderPayouts(rows) {
    const host = $("payoutList");
    host.replaceChildren();
    if (!rows?.length) { host.append(element("div", "empty", "No hay retiros pendientes de gestión.")); return; }
    rows.forEach((row) => {
      const card = element("article", "operation");
      const head = element("div", "operation-head");
      const title = element("div");
      title.append(element("h3", "", playerName(row)), element("p", "", "Solicitud: " + date(row.created_at) + " · Estado: " + (row.status || "—")), element("span", "pill", "BEP20 · GESTIÓN MANUAL"));
      head.append(title, element("strong", "amount", money(row.amount) + " USDT netos"));
      card.append(head);
      const details = element("div", "details");
      details.append(
        detail("BRUTO", money(Number(row.gross_amount_us || 0) / 1000) + " USDT"),
        detail("MANTENIMIENTO 20%", money(row.maintenance_fee_usdt) + " USDT"),
        detail("DESBLOQUEO 10%", money(row.unlock_fee_usdt) + " USDT"),
        detail("DIRECCIÓN DESTINO", row.destination_address || "—", true),
        detail("DESBLOQUEO", row.unlock_status || "—"),
        detail("REEMBOLSO DESBLOQUEO", row.unlock_refund_status || "—")
      );
      card.append(details);
      const actions = element("div", "operation-actions");
      const approve = button("Aprobar solicitud", "approve", (ev) => {
        if (!confirm("¿Aprobar la solicitud? Esto no envía fondos; el pago seguirá siendo manual.")) return;
        runOperation(ev.currentTarget, "Aprobando solicitud…", async () => {
          await api("payout_review", { payoutId: row.id, payoutAction: "approve", note: "Aprobado desde el panel de Tesorería." });
        });
      });
      const reject = button("Rechazar", "reject", (ev) => {
        if (!confirm("¿Rechazar esta solicitud? Si existe un desbloqueo verificado, el reembolso se gestiona por separado.")) return;
        runOperation(ev.currentTarget, "Registrando rechazo…", async () => {
          await api("payout_review", { payoutId: row.id, payoutAction: "reject", note: "Rechazado desde el panel de Tesorería." });
        });
      });
      const paid = button("Registrar pago manual", "approve", (ev) => {
        const tx = prompt("Pega el TXID de la transferencia BEP20 ya realizada al jugador:");
        if (!tx) return;
        if (!confirm("¿Registrar como pagado? Se verificará el TXID en BNB Smart Chain antes de cerrar el retiro.")) return;
        runOperation(ev.currentTarget, "Verificando el TXID del pago…", async () => {
          await api("payout_review", { payoutId: row.id, payoutAction: "paid", transactionHash: tx.trim(), note: "Pago manual registrado desde Tesorería." });
        });
      });
      actions.append(approve, reject, paid);
      if (row.status === "rejected" && row.unlock_status === "verified" && row.unlock_refund_status === "pending") {
        const refund = button("Registrar reembolso del desbloqueo", "", (ev) => {
          const tx = prompt("Pega el TXID BEP20 del reembolso enviado al jugador:");
          if (!tx) return;
          runOperation(ev.currentTarget, "Verificando el reembolso…", async () => {
            await api("payout_review", { payoutId: row.id, payoutAction: "refund_unlock", transactionHash: tx.trim(), note: "Reembolso manual registrado desde Tesorería." });
          });
        });
        actions.append(refund);
      }
      card.append(actions);
      host.append(card);
    });
  }
  function renderEnergyPurchases(rows) {
    const host = $("energyPurchaseList");
    host.replaceChildren();
    if (!rows?.length) { host.append(element("div", "empty", "No hay compras de energía pendientes de revisión.")); return; }
    rows.forEach((row) => {
      const card = element("article", "operation");
      const head = element("div", "operation-head");
      const title = element("div");
      title.append(
        element("h3", "", playerName(row)),
        element("p", "", "Solicitud: " + date(row.created_at)),
        element("span", "pill", "BEP20 · PENDIENTE")
      );
      head.append(title, element("strong", "amount", money(row.amount_usdt) + " USDT"));
      card.append(head);
      const details = element("div", "details");
      details.append(
        detail("RECARGA", Number(row.energy_points || 100).toLocaleString("es-ES") + " puntos"),
        detail("TXID", row.tx_hash || "—", true),
        detail("ID SOLICITUD", row.id),
        detail("JUGADOR", row.player_id)
      );
      card.append(details);
      const actions = element("div", "operation-actions");
      const approve = button("Verificar y acreditar +100", "approve", (ev) => {
        if (!confirm("¿Verificar esta transferencia BEP20 y acreditar 100 puntos de energía? Solo se aprobará si el TXID acredita exactamente 1 USDT a la billetera oficial y tiene al menos 15 confirmaciones.")) return;
        runOperation(ev.currentTarget, "Verificando TXID BEP20 y acreditando la reserva…", async () => {
          await energyApi("energy_purchase_admin_review", {
            requestId: row.id, approve: true,
            note: "Verificado y aprobado desde Tesorería."
          });
        });
      });
      const reject = button("Rechazar", "reject", (ev) => {
        if (!confirm("¿Rechazar esta compra? No se acreditarán puntos.")) return;
        runOperation(ev.currentTarget, "Registrando rechazo…", async () => {
          await energyApi("energy_purchase_admin_review", {
            requestId: row.id, approve: false,
            note: "Rechazado desde Tesorería."
          });
        });
      });
      actions.append(approve, reject);
      card.append(actions);
      host.append(card);
    });
  }
  function renderAudit(rows) {
    const host = $("auditList");
    host.replaceChildren();
    if (!rows?.length) { host.append(element("div", "empty", "Todavía no hay eventos de auditoría para mostrar.")); return; }
    rows.forEach((row) => {
      const item = element("div", "audit-row");
      item.append(element("time", "", date(row.created_at)));
      const content = element("div");
      content.append(element("b", "", row.action || "Evento"), element("small", "", [row.target_type, row.target_id, row.actor_user_id].filter(Boolean).join(" · ")));
      const summary = row.details && JSON.stringify(row.details);
      if (summary && summary !== "{}") content.append(element("small", "", summary.slice(0, 500)));
      item.append(content);
      host.append(item);
    });
  }
  function renderSummary(data) {
    state.summary = data;
    text($("pendingDeposits"), data.pendingDeposits);
    text($("openPayouts"), data.openPayouts);
    text($("availableUSDT"), money(data.playerAvailableUsdt) + " USDT");
    text($("pendingUSDT"), money(data.playerPendingUsdt) + " USDT");
    text($("shortcutDeposits"), data.pendingDeposits + " pendientes ↗");
    text($("shortcutPayouts"), data.openPayouts + " abiertos ↗");
    text($("bepAddress"), data.bep20Address || "Dirección no configurada");
    text($("confirmations"), data.minBep20Confirmations ?? "—");
    text($("autoCredit"), data.autoCreditEnabled ? "ACTIVA" : "DESACTIVADA");
    $("depositToggle").setAttribute("aria-pressed", String(!!data.depositIntakeEnabled));
    $("withdrawalToggle").setAttribute("aria-pressed", String(!!data.withdrawalIntakeEnabled));
    if ($("energyPurchaseToggle")) $("energyPurchaseToggle").setAttribute("aria-pressed", String(!!data.energyPurchaseIntakeEnabled));
  }
  async function loadAll() {
    showMessage("Actualizando datos de tesorería…");
    const [summary, deposits, payouts, audit, energy] = await Promise.all([
      api("treasury_summary"), api("deposit_queue"), api("payout_queue"), api("treasury_audit"),
      energyApi("energy_purchase_admin_queue")
    ]);
    const energyData = energy.data || [];
    renderSummary({...summary.data, energyPurchaseIntakeEnabled:!!energy.intakeEnabled});
    renderDeposits(deposits.data || []);
    renderPayouts(payouts.data || []);
    renderEnergyPurchases(energyData); 
    renderAudit(audit.data || []);
    showMessage("Datos actualizados · " + new Date().toLocaleTimeString("es-ES"));
  }
  async function changeIntake(kind, node) {
    const currently = kind === "deposits" ? state.summary?.depositIntakeEnabled : state.summary?.withdrawalIntakeEnabled;
    const label = kind === "deposits" ? "recepción de depósitos" : "solicitudes de retiro";
    if (!confirm("¿" + (currently ? "Desactivar" : "Activar") + " " + label + "?")) return;
    await runOperation(node, "Actualizando control…", async () => {
      await api("treasury_set_intake", { kind, enabled: !currently });
    });
  }
  async function changeEnergyIntake(node) {
    const currently = $("energyPurchaseToggle")?.getAttribute("aria-pressed") === "true";
    if (!confirm("¿" + (currently ? "Desactivar" : "Activar") + " las compras de energía? " +
      (currently ? "Los jugadores dejarán de poder registrar nuevas compras." : "Los jugadores podrán enviar 1 USDT por BEP20 para solicitar 100 puntos, sujetos a verificación y aprobación manual.") )) return;
    await runOperation(node, "Actualizando recepción de compras de energía…", async () => {
      await energyApi("energy_purchase_admin_set_intake", { enabled: !currently });
    });
  }
  async function enterPanel() {
    const session = await getSession();
    if (!session) { $("authGate").hidden = false; $("panel").hidden = true; $("signOut").hidden = true; return; }
    $("adminEmail").textContent = session.user?.email || "Administrador autorizado";
    $("authGate").hidden = true;
    $("panel").hidden = false;
    $("signOut").hidden = false;
    await loadAll();
  }
  function initTabs() {
    document.querySelectorAll("[data-tab]").forEach((node) => node.addEventListener("click", () => {
      const tab = node.dataset.tab;
      document.querySelectorAll("[data-tab]").forEach((item) => item.classList.toggle("active", item === node));
      document.querySelectorAll(".tab-content").forEach((item) => { item.hidden = item.id !== "tab-" + tab; });
    }));
    document.querySelectorAll("[data-open-tab]").forEach((node) => node.addEventListener("click", () => {
      document.querySelector('[data-tab="' + node.dataset.openTab + '"]').click();
    }));
    document.querySelectorAll("[data-reload]").forEach((node) => node.addEventListener("click", async () => {
      try {
        if (node.dataset.reload === "deposits") renderDeposits((await api("deposit_queue")).data || []);
        if (node.dataset.reload === "payouts") renderPayouts((await api("payout_queue")).data || []);
        if (node.dataset.reload === "audit") renderAudit((await api("treasury_audit")).data || []);
        if (node.dataset.reload === "energy") renderEnergyPurchases((await energyApi("energy_purchase_admin_queue")).data || []);
      } catch (error) { showMessage(error.message, true); }
    }));
  }
  async function start() {
    if (!config?.url || !config?.anonKey || !supabaseLib?.createClient) {
      $("loginMessage").textContent = "No se pudo cargar la configuración segura del proyecto.";
      return;
    }
    state.client = supabaseLib.createClient(config.url, config.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    initTabs();
    $("energyPurchaseToggle")?.addEventListener("click", (event) => { void changeEnergyIntake(event.currentTarget); });
    $("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const btn = $("loginButton");
      btn.disabled = true;
      $("loginMessage").textContent = "Verificando credenciales…";
      try {
        const { error } = await state.client.auth.signInWithPassword({
          email: $("email").value.trim(), password: $("password").value
        });
        if (error) throw error;
        await enterPanel();
      } catch (error) {
        $("panel").hidden = true;
        $("authGate").hidden = false;
        $("signOut").hidden = true;
        $("loginMessage").textContent = error.message || "No se pudo iniciar sesión o la cuenta no está autorizada para Tesorería.";
      } finally { btn.disabled = false; }
    });
    $("signOut").addEventListener("click", async () => {
      await state.client.auth.signOut();
      state.session = null;
      $("panel").hidden = true;
      $("authGate").hidden = false;
      $("signOut").hidden = true;
      $("password").value = "";
      $("loginMessage").textContent = "Sesión cerrada.";
    });
    $("refresh").addEventListener("click", async () => {
      try { await loadAll(); } catch (error) { showMessage(error.message, true); }
    });
    $("depositToggle").addEventListener("click", () => changeIntake("deposits", $("depositToggle")).catch(error => showMessage(error.message, true)));
    $("withdrawalToggle").addEventListener("click", () => changeIntake("withdrawals", $("withdrawalToggle")).catch(error => showMessage(error.message, true)));
    $("copyAddress").addEventListener("click", async () => {
      const address = state.summary?.bep20Address || "";
      if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return showMessage("No hay una dirección BEP20 válida configurada.", true);
      try { await navigator.clipboard.writeText(address); showMessage("Dirección BEP20 copiada."); }
      catch (_) { showMessage("No se pudo copiar automáticamente.", true); }
    });
    $("runDiagnostic").addEventListener("click", async () => {
      const btn = $("runDiagnostic");
      btn.disabled = true;
      text($("diagnosticText"), "Consultando RPC de BNB Smart Chain…");
      try {
        const result = await diagnostic();
        const bsc = result.bsc || {};
        text($("diagnosticText"), bsc.ok ? "Conexión correcta · Chain ID " + bsc.chainId + " · bloque " + bsc.latestBlock + " · USDT " + bsc.decimals + " decimales." : (bsc.error || "No se pudo verificar BNB Smart Chain."));
      } catch (error) { text($("diagnosticText"), error.message); }
      finally { btn.disabled = false; }
    });
    try { await enterPanel(); }
    catch (error) {
      $("authGate").hidden = false;
      $("panel").hidden = true;
      $("loginMessage").textContent = error.message || "Esta cuenta no tiene autorización para Tesorería.";
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();