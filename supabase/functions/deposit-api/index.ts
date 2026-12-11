import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { normalizeTxHash, normalizeUsdtAmount } from "./validation.ts";
import { verifyIncomingUsdt } from "./blockchain.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return reply({ error: "Configuración incompleta" }, 500);
    const bearer = req.headers.get("Authorization") || "";
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    if (!token) return reply({ error: "Sesión no válida" }, 401);
    const userClient = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return reply({ error: "Sesión expirada" }, 401);
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "Solicitud no válida" }, 400);
    const action = typeof body.action === "string" ? body.action : "";

    const adminActions = ["deposit_queue", "deposit_verify", "deposit_review", "payout_queue", "treasury_summary"];
    if (adminActions.includes(action)) {
      const { data: adminRow, error: adminLookupError } = await db.from("admin_users").select("role,is_active")
        .eq("user_id", auth.user.id).maybeSingle();
      if (adminLookupError || !adminRow?.is_active || !["super_admin", "admin", "finance"].includes(adminRow.role)) {
        return reply({ error: "Solo tesorería autorizada puede acceder." }, 403);
      }
      if (action === "treasury_summary") {
        const [pending, payouts, wallets, cfg] = await Promise.all([
          db.from("deposit_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
          db.from("cash_payout_requests").select("id", { count: "exact", head: true }).in("status", ["requested", "under_review", "approved", "processing"]),
          db.from("cash_wallets").select("available_balance,pending_balance").eq("asset_code", "USDT"),
          db.from("treasury_config").select("deposit_intake_enabled,auto_credit_enabled,min_trc20_confirmations,min_bep20_confirmations,trc20_address,bep20_address").eq("id", true).single(),
        ]);
        if (pending.error || payouts.error || wallets.error || !cfg.data) return reply({ error: "No se pudo cargar el resumen de tesorería." }, 500);
        const available = (wallets.data || []).reduce((n, w) => n + Number(w.available_balance || 0), 0);
        const pendingBalance = (wallets.data || []).reduce((n, w) => n + Number(w.pending_balance || 0), 0);
        return reply({ ok: true, data: {
          pendingDeposits: pending.count || 0, openPayouts: payouts.count || 0,
          playerAvailableUsdt: available, playerPendingUsdt: pendingBalance,
          depositIntakeEnabled: cfg.data.deposit_intake_enabled, autoCreditEnabled: cfg.data.auto_credit_enabled,
          minTrc20Confirmations: cfg.data.min_trc20_confirmations, minBep20Confirmations: cfg.data.min_bep20_confirmations,
          trc20Address: cfg.data.trc20_address, bep20Address: cfg.data.bep20_address,
        } });
      }
      if (action === "deposit_queue") {
        const { data, error: depositQueueError } = await db.from("deposit_requests")
          .select("id,player_id,network,amount_usdt,tx_hash,status,created_at,players(display_name,username,telegram_id)")
          .eq("status", "pending").order("created_at", { ascending: true }).limit(100);
        if (depositQueueError) return reply({ error: "No se pudo consultar la cola de depósitos." }, 500);
        return reply({ ok: true, data: data || [] });
      }
      if (action === "payout_queue") {
        const { data, error: payoutQueueError } = await db.from("cash_payout_requests")
          .select("id,player_id,asset_code,network,amount,destination_address,status,created_at,review_note,players(display_name,username,telegram_id)")
          .in("status", ["requested", "under_review", "approved", "processing"])
          .order("created_at", { ascending: true }).limit(100);
        if (payoutQueueError) return reply({ error: "No se pudo consultar la cola de retiros." }, 500);
        return reply({ ok: true, data: data || [] });
      }
      const depositId = typeof body.depositId === "string" ? body.depositId : "";
      if (!isUuid(depositId)) return reply({ error: "Identificador de depósito no válido." }, 400);
      const { data: deposit, error: depositError } = await db.from("deposit_requests")
        .select("id,player_id,network,amount_usdt,tx_hash,status").eq("id", depositId).maybeSingle();
      if (depositError || !deposit) return reply({ error: "Depósito no encontrado." }, 404);
      if (deposit.status !== "pending") return reply({ error: "El depósito ya fue procesado." }, 409);
      if (action === "deposit_review" && body.approve === false) {
        const { data, error: rejectionError } = await db.rpc("impetu_review_deposit", {
          p_admin_user_id: auth.user.id, p_deposit_id: depositId, p_approve: false,
          p_confirmations: 0, p_verification_source: "admin_rejection", p_verification_evidence: {},
          p_admin_note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
        });
        if (rejectionError) return reply({ error: "No se pudo rechazar el depósito." }, 400);
        return reply({ ok: true, data });
      }
      if (action === "deposit_review" && body.approve !== true) return reply({ error: "Debes indicar aprobar o rechazar." }, 400);
      const { data: cfg, error: cfgError } = await db.from("treasury_config")
        .select("trc20_address,bep20_address,min_trc20_confirmations,min_bep20_confirmations")
        .eq("id", true).single();
      if (cfgError || !cfg) return reply({ error: "Configuración de tesorería no disponible." }, 503);
      const network = deposit.network as "TRC20" | "BEP20";
      const recipient = network === "TRC20" ? cfg.trc20_address : cfg.bep20_address;
      const minConfirmations = network === "TRC20" ? cfg.min_trc20_confirmations : cfg.min_bep20_confirmations;
      const evidence = await verifyIncomingUsdt({
        network, txHash: deposit.tx_hash, recipient, amount: String(deposit.amount_usdt), minConfirmations,
      });
      if (!evidence.verified) return reply({ ok: false, verified: false, reason: evidence.reason, evidence }, 422);
      if (action === "deposit_verify") return reply({ ok: true, verified: true, evidence });
      const { data, error } = await db.rpc("impetu_review_deposit", {
        p_admin_user_id: auth.user.id, p_deposit_id: depositId, p_approve: true,
        p_confirmations: evidence.confirmations,
        p_verification_source: evidence.verificationSource,
        p_verification_evidence: evidence,
        p_admin_note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
      });
      if (error) return reply({ error: "La verificación pasó, pero no se pudo acreditar el depósito. No reintentes manualmente; revisa auditoría." }, 400);
      return reply({ ok: true, verified: true, evidence, data });
    }

    const { data: player, error: playerError } = await db.from("players")
      .select("id,status").eq("auth_user_id", auth.user.id).maybeSingle();
    if (playerError || !player || player.status !== "active") return reply({ error: "Jugador no activo" }, 403);

    if (action === "deposit_info") {
      const { data: playerDepositConfig, error: playerDepositConfigError } = await db.from("treasury_config")
        .select("asset_code,trc20_address,bep20_address,deposit_intake_enabled,auto_credit_enabled,min_trc20_confirmations,min_bep20_confirmations")
        .eq("id", true).single();
      if (playerDepositConfigError || !playerDepositConfig) return reply({ error: "Configuración de tesorería no disponible" }, 503);
      return reply({ ok: true, data: {
        asset: playerDepositConfig.asset_code,
        networks: {
          TRC20: { address: playerDepositConfig.trc20_address, minimumConfirmations: playerDepositConfig.min_trc20_confirmations },
          BEP20: { address: playerDepositConfig.bep20_address, minimumConfirmations: playerDepositConfig.min_bep20_confirmations },
        },
        intakeEnabled: playerDepositConfig.deposit_intake_enabled, automaticCreditEnabled: playerDepositConfig.auto_credit_enabled,
      }});
    }
    if (action === "deposit_history") {
      const { data, error } = await db.from("deposit_requests")
        .select("id,network,amount_usdt,tx_hash,status,credited_amount_usdt,created_at,reviewed_at,verified_confirmations")
        .eq("player_id", player.id).order("created_at", { ascending: false }).limit(25);
      if (error) return reply({ error: "No se pudo consultar el historial de depósitos." }, 500);
      return reply({ ok: true, data: data || [] });
    }
    if (action === "deposit_submit") {
      const { data: cfg, error } = await db.from("treasury_config").select("deposit_intake_enabled").eq("id", true).single();
      if (error || !cfg?.deposit_intake_enabled) return reply({ error: "Los depósitos aún no están habilitados." }, 423);
      const network = body.network;
      const txHash = normalizeTxHash(body.txHash);
      const amountUsdt = normalizeUsdtAmount(body.amountUsdt);
      if (!["TRC20", "BEP20"].includes(network)) return reply({ error: "Red no válida" }, 400);
      if (!txHash || !amountUsdt) return reply({ error: "TXID o importe USDT no válido." }, 400);
      const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { count, error: rateError } = await db.from("deposit_requests").select("id", { count: "exact", head: true })
        .eq("player_id", player.id).gte("created_at", since);
      if (rateError) return reply({ error: "No se pudo validar el límite de solicitudes." }, 503);
      if ((count || 0) >= 5) return reply({ error: "Límite temporal alcanzado." }, 429);
      const { data, error: depositInsertError } = await db.from("deposit_requests").insert({
        player_id: player.id, network, amount_usdt: amountUsdt, tx_hash: txHash, status: "pending",
      }).select("id,status,network,amount_usdt,tx_hash,created_at").single();
      if (depositInsertError) return reply({ error: depositInsertError.code === "23505" ? "Este TXID ya fue registrado." : "No se pudo registrar el depósito." }, depositInsertError.code === "23505" ? 409 : 400);
      return reply({ ok: true, data }, 201);
    }
    return reply({ error: "Acción no permitida" }, 400);
  } catch (error) {
    console.error("deposit-api unexpected error", error);
    return reply({ error: "Error interno de tesorería. Inténtalo más tarde." }, 500);
  }
});
