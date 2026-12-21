import { createClient } from "npm:@supabase/supabase-js@2";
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

    const adminActions = ["deposit_queue", "deposit_verify", "deposit_review", "payout_queue", "payout_review", "treasury_summary", "treasury_set_intake", "treasury_audit"];
    if (adminActions.includes(action)) {
      const { data: adminRow, error: adminLookupError } = await db.from("admin_users").select("role,is_active")
        .eq("user_id", auth.user.id).maybeSingle();
      if (adminLookupError || !adminRow?.is_active || !["super_admin", "admin", "finance"].includes(adminRow.role)) {
        return reply({ error: "Solo tesorería autorizada puede acceder." }, 403);
      }
      if (action === "treasury_set_intake") {
        if (adminRow.role !== "super_admin" && adminRow.role !== "admin") {
          return reply({ error: "Solo el administrador principal puede cambiar estos controles." }, 403);
        }
        const kind = body.kind;
        const enabled = body.enabled;
        if (!["deposits", "withdrawals"].includes(kind) || typeof enabled !== "boolean") {
          return reply({ error: "Control o estado no válido." }, 400);
        }
        const { data: updated, error: updateError } = await db.rpc("impetu_admin_set_treasury_intake", {
          p_admin_user_id: auth.user.id,
          p_kind: kind,
          p_enabled: enabled,
        });
        if (updateError || !updated?.ok) return reply({ error: "No se pudo actualizar y registrar el control de tesorería." }, 500);
        return reply({ ok: true, data: {
          depositIntakeEnabled: updated.depositIntakeEnabled,
          withdrawalIntakeEnabled: updated.withdrawalIntakeEnabled,
          autoCreditEnabled: updated.autoCreditEnabled,
          changed: kind, enabled
        } });
      }
      if (action === "treasury_summary") {
        const [pending, payouts, wallets, cfg] = await Promise.all([
          db.from("deposit_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
          db.from("cash_payout_requests").select("id", { count: "exact", head: true }).or("status.in.(requested,under_review,approved,processing),and(status.eq.rejected,unlock_status.eq.verified,unlock_refund_status.eq.pending)"),
          db.from("cash_wallets").select("available_balance,pending_balance").eq("asset_code", "USDT"),
          db.from("treasury_config").select("deposit_intake_enabled,withdrawal_intake_enabled,auto_credit_enabled,min_bep20_confirmations,bep20_address").eq("id", true).single(),
        ]);
        if (pending.error || payouts.error || wallets.error || !cfg.data) return reply({ error: "No se pudo cargar el resumen de tesorería." }, 500);
        const available = (wallets.data || []).reduce((n, w) => n + Number(w.available_balance || 0), 0);
        const pendingBalance = (wallets.data || []).reduce((n, w) => n + Number(w.pending_balance || 0), 0);
        return reply({ ok: true, data: {
          pendingDeposits: pending.count || 0, openPayouts: payouts.count || 0,
          playerAvailableUsdt: available, playerPendingUsdt: pendingBalance,
          depositIntakeEnabled: cfg.data.deposit_intake_enabled, withdrawalIntakeEnabled: cfg.data.withdrawal_intake_enabled, autoCreditEnabled: cfg.data.auto_credit_enabled,
          minBep20Confirmations: cfg.data.min_bep20_confirmations, bep20Address: cfg.data.bep20_address,
        } });
      }
      if (action === "treasury_audit") {
        const { data, error: auditError } = await db.from("admin_audit_logs")
          .select("id,actor_user_id,action,target_type,target_id,details,created_at")
          .order("created_at", { ascending: false }).limit(100);
        if (auditError) return reply({ error: "No se pudo consultar la auditoría de tesorería." }, 500);
        return reply({ ok: true, data: data || [] });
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
          .select("id,player_id,asset_code,network,amount,destination_address,status,created_at,review_note,gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,unlock_tx_hash,unlock_refund_status,unlock_refund_tx_hash,unlock_refunded_at,transaction_hash,reviewed_at,paid_at,players(display_name,username,telegram_id)")
          .or("status.in.(requested,under_review,approved,processing),and(status.eq.rejected,unlock_status.eq.verified,unlock_refund_status.eq.pending)")
          .order("created_at", { ascending: true }).limit(100);
        if (payoutQueueError) return reply({ error: "No se pudo consultar la cola de retiros." }, 500);
        return reply({ ok: true, data: data || [] });
      }
      if (action === "payout_review") {
        const payoutId = typeof body.payoutId === "string" ? body.payoutId : "";
        const payoutAction = typeof body.payoutAction === "string" ? body.payoutAction : "";
        if (!isUuid(payoutId) || !["approve", "reject", "paid", "refund_unlock"].includes(payoutAction)) {
          return reply({ error: "Solicitud de operación de retiro no válida." }, 400);
        }
        if (payoutAction !== "reject") {
          const { data: payoutMeta, error: payoutMetaError } = await db.from("cash_payout_requests").select("network").eq("id", payoutId).maybeSingle();
          if (payoutMetaError || !payoutMeta) return reply({ error: "Retiro no encontrado." }, 404);
          if (payoutMeta.network !== "BEP20") return reply({ error: "La única red admitida por Tesorería es BEP20." }, 409);
        }
        let transactionHash: string | null = null;
        if (payoutAction === "paid" || payoutAction === "refund_unlock") {
          const { data: payout, error: payoutError } = await db.from("cash_payout_requests")
            .select("network,status,amount,destination_address,unlock_fee_usdt").eq("id", payoutId).maybeSingle();
          if (payoutError || !payout) return reply({ error: "Retiro no encontrado." }, 404);
          if (payout.network !== "BEP20") return reply({ error: "La única red admitida por Tesorería es BEP20." }, 409);
          const normalized = normalizeTxHash(typeof body.transactionHash === "string"
            ? body.transactionHash.replace(/^0x/i, "") : "");
          if (!normalized) return reply({ error: "TXID BEP20 no válido." }, 400);
          transactionHash = "0x" + normalized;
          const { data: cfg, error: cfgError } = await db.from("treasury_config")
            .select("min_bep20_confirmations,bep20_address").eq("id", true).single();
          if (cfgError || !cfg?.bep20_address) return reply({ error: "Configuración de verificación BEP20 no disponible." }, 503);
          const expectedAmount = payoutAction === "paid" ? String(payout.amount) : String(payout.unlock_fee_usdt);
          const evidence = await verifyIncomingUsdt({
            network: "BEP20", txHash: transactionHash,
            recipient: payout.destination_address, amount: expectedAmount,
            minConfirmations: cfg.min_bep20_confirmations,
            sender: cfg.bep20_address,
          });
          if (!evidence.verified) return reply({
            ok: false, verified: false,
            error: "La transferencia no pudo verificarse en BNB Smart Chain: " + evidence.reason,
            evidence,
          }, 422);
        }
        if (payoutAction === "refund_unlock") {
          const { data, error } = await db.rpc("impetu_admin_refund_payout_unlock", {
            p_admin_user_id: auth.user.id, p_payout_id: payoutId,
            p_transaction_hash: transactionHash,
            p_note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
          });
          if (error) return reply({ error: error.message || "No se pudo registrar el reembolso." }, 400);
          return reply({ ok: true, data });
        }
        const { data, error } = await db.rpc("impetu_admin_review_payout", {
          p_admin_user_id: auth.user.id, p_payout_id: payoutId, p_action: payoutAction,
          p_note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
          p_transaction_hash: transactionHash,
        });
        if (error) return reply({ error: error.message || "No se pudo actualizar el retiro." }, 400);
        return reply({ ok: true, data });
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
      if (deposit.network !== "BEP20") return reply({ error: "La única red admitida por Tesorería es BEP20." }, 409);
      const { data: cfg, error: cfgError } = await db.from("treasury_config")
        .select("bep20_address,min_bep20_confirmations").eq("id", true).single();
      if (cfgError || !cfg) return reply({ error: "Configuración de tesorería no disponible." }, 503);
      const evidence = await verifyIncomingUsdt({
        network: "BEP20", txHash: deposit.tx_hash, recipient: cfg.bep20_address,
        amount: String(deposit.amount_usdt), minConfirmations: cfg.min_bep20_confirmations,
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

    if (action === "payout_submit") {
      const { data: payoutConfig, error: payoutConfigError } = await db.from("treasury_config")
        .select("withdrawal_intake_enabled").eq("id", true).single();
      if (payoutConfigError || !payoutConfig?.withdrawal_intake_enabled) {
        return reply({ error: "Las solicitudes de retiro están desactivadas por separado de los depósitos." }, 423);
      }
      const grossRaw = typeof body.grossAmountUs === "string" || typeof body.grossAmountUs === "number"
        ? String(body.grossAmountUs).trim() : "";
      if (!/^[0-9]{1,15}$/.test(grossRaw)) return reply({ error: "Importe bruto en US no válido." }, 400);
      const grossAmountUs = Number(grossRaw);
      if (!Number.isSafeInteger(grossAmountUs) || grossAmountUs < 10000) {
        return reply({ error: "El mínimo de retiro es 10 USDT brutos (10.000 US)." }, 400);
      }
      const network = body.network;
      if (network !== "BEP20") return reply({ error: "ÍMPETU US solo acepta BEP20 para nuevos retiros." }, 400);
      const destinationAddress = typeof body.destinationAddress === "string" ? body.destinationAddress.trim() : "";
      if (!/^0x[0-9a-fA-F]{40}$/.test(destinationAddress)) return reply({ error: "Dirección BEP20 no válida." }, 400);
      const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey : "";
      const { data, error } = await db.rpc("impetu_create_payout_request", {
        p_player_id: player.id, p_gross_amount_us: grossAmountUs, p_network: network,
        p_destination_address: destinationAddress, p_idempotency_key: idempotencyKey,
      });
      if (error) return reply({ error: error.message || "No se pudo crear la solicitud de retiro." }, 400);
      return reply({ ok: true, data }, 201);
    }
    if (action === "payout_unlock_submit") {
      // Existing payout requests may finish unlock verification even when new withdrawals are disabled.
      const payoutId = typeof body.payoutId === "string" ? body.payoutId : "";
      const txHash = normalizeTxHash(typeof body.txHash === "string" ? body.txHash.replace(/^0x/i, "") : "");
      if (!isUuid(payoutId) || !txHash) return reply({ error: "Solicitud o TXID de desbloqueo no válido." }, 400);
      const { data: payout, error: payoutError } = await db.from("cash_payout_requests")
        .select("id,network,unlock_fee_usdt,status,unlock_status")
        .eq("id", payoutId).eq("player_id", player.id).maybeSingle();
      if (payoutError || !payout) return reply({ error: "Solicitud de retiro no encontrada." }, 404);
      if (payout.status !== "under_review" || payout.unlock_status !== "pending") {
        return reply({ error: "Esta solicitud no está esperando el pago de desbloqueo." }, 409);
      }
      if (payout.network !== "BEP20") return reply({ error: "La única red admitida por Tesorería es BEP20." }, 409);
      const normalizedTxHash = "0x" + txHash;
      const { data: cfg, error: cfgError } = await db.from("treasury_config")
        .select("bep20_address,min_bep20_confirmations").eq("id", true).single();
      if (cfgError || !cfg) return reply({ error: "Configuración de tesorería no disponible." }, 503);
      const evidence = await verifyIncomingUsdt({
        network: "BEP20", txHash: normalizedTxHash, recipient: cfg.bep20_address,
        amount: String(payout.unlock_fee_usdt), minConfirmations: cfg.min_bep20_confirmations,
      });
      if (!evidence.verified) return reply({ ok: false, verified: false, reason: evidence.reason }, 422);
      const { data, error } = await db.rpc("impetu_confirm_payout_unlock", {
        p_player_id: player.id, p_payout_id: payoutId, p_tx_hash: normalizedTxHash,
        p_confirmations: evidence.confirmations, p_verification_source: evidence.verificationSource,
        p_evidence: evidence,
      });
      if (error) return reply({ error: error.message || "No se pudo confirmar el desbloqueo." }, 400);
      return reply({ ok: true, verified: true, evidence, data });
    }
    if (action === "payout_balance") {
      const { data: wallet, error } = await db.from("wallets").select("balance_us")
        .eq("player_id", player.id).maybeSingle();
      if (error) return reply({ error: "No se pudo consultar el saldo disponible." }, 500);
      return reply({ ok: true, data: { balanceUS: Number(wallet?.balance_us || 0) } });
    }
    if (action === "payout_history") {
      const { data, error } = await db.from("cash_payout_requests")
        .select("id,asset_code,network,amount,destination_address,status,gross_amount_us,maintenance_fee_usdt,unlock_fee_usdt,unlock_status,unlock_tx_hash,unlock_refund_status,unlock_refund_tx_hash,unlock_refunded_at,transaction_hash,review_note,created_at,reviewed_at,paid_at")
        .eq("player_id", player.id).order("created_at", { ascending: false }).limit(25);
      if (error) return reply({ error: "No se pudo consultar el historial de retiros." }, 500);
      return reply({ ok: true, data: data || [] });
    }
    if (action === "deposit_info") {
      const { data: playerDepositConfig, error: playerDepositConfigError } = await db.from("treasury_config")
        .select("asset_code,bep20_address,deposit_intake_enabled,withdrawal_intake_enabled,auto_credit_enabled,min_bep20_confirmations")
        .eq("id", true).single();
      if (playerDepositConfigError || !playerDepositConfig) return reply({ error: "Configuración de tesorería no disponible" }, 503);
      return reply({ ok: true, data: {
        asset: playerDepositConfig.asset_code,
        networks: {
          BEP20: { address: playerDepositConfig.bep20_address, minimumConfirmations: playerDepositConfig.min_bep20_confirmations },
        },
        intakeEnabled: playerDepositConfig.deposit_intake_enabled, withdrawalIntakeEnabled: playerDepositConfig.withdrawal_intake_enabled, automaticCreditEnabled: playerDepositConfig.auto_credit_enabled,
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
      if (network !== "BEP20") return reply({ error: "ÍMPETU US solo acepta BEP20 para nuevos depósitos." }, 400);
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
