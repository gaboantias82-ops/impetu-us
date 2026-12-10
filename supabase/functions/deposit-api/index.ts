import { createClient } from "npm:@supabase/supabase-js@2";
import { normalizeTxHash, normalizeUsdtAmount } from "./validation.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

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

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply({ error: "Solicitud no válida" }, 400);
    const action = typeof body.action === "string" ? body.action : "";

    // Admin review is authorized by admin_users and must not depend on a player profile.
    if (action === "deposit_review" || action === "deposit_queue") {
      const { data: adminRow, error: adminError } = await admin.from("admin_users")
        .select("role,is_active").eq("user_id", auth.user.id).maybeSingle();
      if (adminError || !adminRow?.is_active || !["super_admin","admin","finance"].includes(adminRow.role)) {
        return reply({ error: "Solo tesorería autorizada puede revisar depósitos." }, 403);
      }
      if (action === "deposit_queue") {
        const { data, error } = await admin.from("deposit_requests")
          .select("id,player_id,network,amount_usdt,tx_hash,status,created_at,players(display_name,username,telegram_id)")
          .eq("status", "pending").order("created_at", { ascending: true }).limit(100);
        if (error) return reply({ error: "No se pudo consultar la cola de depósitos." }, 500);
        return reply({ ok: true, data: data || [] });
      }
      if (typeof body.approve !== "boolean") return reply({ error: "Debes indicar aprobar o rechazar." }, 400);
      const depositId = typeof body.depositId === "string" ? body.depositId : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(depositId)) {
        return reply({ error: "Identificador de depósito no válido." }, 400);
      }
      const confirmations = Number(body.confirmations);
      if (body.approve === true && (!Number.isInteger(confirmations) || confirmations < 0 || confirmations > 1000000)) {
        return reply({ error: "Número de confirmaciones no válido." }, 400);
      }
      const { data, error } = await admin.rpc("impetu_review_deposit", {
        p_admin_user_id: auth.user.id,
        p_deposit_id: depositId,
        p_approve: body.approve === true,
        p_tx_verified: body.txVerified === true,
        p_network_verified: body.networkVerified === true,
        p_recipient_verified: body.recipientVerified === true,
        p_confirmations: Number.isInteger(confirmations) ? confirmations : 0,
        p_admin_note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
      });
      if (error) return reply({ error: "No se pudo procesar la revisión del depósito." }, 400);
      return reply({ ok: true, data });
    }

    const { data: player, error: playerError } = await admin.from("players")
      .select("id,status").eq("auth_user_id", auth.user.id).maybeSingle();
    if (playerError || !player || player.status !== "active") return reply({ error: "Jugador no activo" }, 403);

    if (action === "deposit_info") {
      const { data: cfg, error } = await admin.from("treasury_config")
        .select("asset_code,trc20_address,bep20_address,deposit_intake_enabled,auto_credit_enabled,min_trc20_confirmations,min_bep20_confirmations")
        .eq("id", true).single();
      if (error || !cfg) return reply({ error: "Configuración de tesorería no disponible" }, 503);
      return reply({ ok: true, data: {
        asset: cfg.asset_code,
        networks: {
          TRC20: { address: cfg.trc20_address, minimumConfirmations: cfg.min_trc20_confirmations },
          BEP20: { address: cfg.bep20_address, minimumConfirmations: cfg.min_bep20_confirmations },
        },
        intakeEnabled: cfg.deposit_intake_enabled,
        automaticCreditEnabled: cfg.auto_credit_enabled,
      }});
    }

    if (action === "deposit_history") {
      const { data, error } = await admin.from("deposit_requests")
        .select("id,network,amount_usdt,tx_hash,status,credited_amount_usdt,created_at,reviewed_at,verified_confirmations")
        .eq("player_id", player.id).order("created_at", { ascending: false }).limit(25);
      if (error) return reply({ error: "No se pudo consultar el historial de depósitos." }, 500);
      return reply({ ok: true, data: data || [] });
    }

    if (action === "deposit_submit") {
      const { data: cfg, error: cfgError } = await admin.from("treasury_config")
        .select("deposit_intake_enabled").eq("id", true).single();
      if (cfgError || !cfg?.deposit_intake_enabled) {
        return reply({ error: "Los depósitos aún no están habilitados para el público." }, 423);
      }

      const network = typeof body.network === "string" ? body.network : "";
      const txHash = normalizeTxHash(body.txHash);
      const amountUsdt = normalizeUsdtAmount(body.amountUsdt);
      if (!["TRC20","BEP20"].includes(network)) return reply({ error: "Red no válida" }, 400);
      if (!txHash) return reply({ error: "El TXID debe tener 64 caracteres hexadecimales." }, 400);
      if (!amountUsdt) return reply({ error: "Importe USDT no válido (máximo 8 decimales)." }, 400);

      const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      const { count: recentCount, error: rateError } = await admin.from("deposit_requests")
        .select("id", { count: "exact", head: true })
        .eq("player_id", player.id).gte("created_at", since);
      if (rateError) return reply({ error: "No se pudo validar el límite de solicitudes." }, 503);
      if ((recentCount || 0) >= 5) {
        return reply({ error: "Has alcanzado el límite temporal de solicitudes. Inténtalo más tarde." }, 429);
      }

      const { data, error } = await admin.from("deposit_requests").insert({
        player_id: player.id, network, amount_usdt: amountUsdt, tx_hash: txHash, status: "pending"
      }).select("id,status,network,amount_usdt,tx_hash,created_at").single();
      if (error) {
        if (error.code === "23505") return reply({ error: "Este TXID ya fue registrado." }, 409);
        return reply({ error: "No se pudo registrar el depósito." }, 400);
      }
      return reply({ ok: true, data }, 201);
    }


    return reply({ error: "Acción no permitida" }, 400);
  } catch {
    return reply({ error: "Solicitud no válida o error interno." }, 400);
  }
});
