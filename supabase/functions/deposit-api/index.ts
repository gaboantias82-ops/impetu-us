import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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
    const { data: player, error: playerError } = await admin.from("players")
      .select("id,status").eq("auth_user_id", auth.user.id).maybeSingle();
    if (playerError || !player || player.status !== "active") return reply({ error: "Jugador no activo" }, 403);

    const body = await req.json();
    const action = String(body?.action || "");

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

    if (action === "deposit_submit") {
      const { data: cfg, error: cfgError } = await admin.from("treasury_config")
        .select("deposit_intake_enabled").eq("id", true).single();
      if (cfgError || !cfg?.deposit_intake_enabled) return reply({ error: "Los depósitos aún no están habilitados para el público." }, 423);

      const network = String(body?.network || "");
      const txHash = String(body?.txHash || "").trim();
      const amount = Number(body?.amountUsdt);
      if (!["TRC20","BEP20"].includes(network)) return reply({ error: "Red no válida" }, 400);
      if (!txHash || txHash.length > 160 || !Number.isFinite(amount) || amount <= 0) return reply({ error: "TXID o importe no válido" }, 400);

      const { data, error } = await admin.from("deposit_requests").insert({
        player_id: player.id, network, amount_usdt: amount, tx_hash: txHash, status: "pending"
      }).select("id,status,network,amount_usdt,created_at").single();
      if (error) {
        if (error.code === "23505") return reply({ error: "Este TXID ya fue registrado." }, 409);
        return reply({ error: "No se pudo registrar el depósito." }, 400);
      }
      return reply({ ok: true, data });
    }

    if (action === "deposit_review") {
      const { data: adminRow } = await admin.from("admin_users").select("role,is_active")
        .eq("user_id", auth.user.id).maybeSingle();
      if (!adminRow?.is_active || !["owner","admin","finance"].includes(adminRow.role)) {
        return reply({ error: "Solo tesorería autorizada puede revisar depósitos." }, 403);
      }
      const { data, error } = await admin.rpc("impetu_review_deposit", {
        p_admin_user_id: auth.user.id,
        p_deposit_id: body?.depositId,
        p_approve: body?.approve === true,
        p_tx_verified: body?.txVerified === true,
        p_network_verified: body?.networkVerified === true,
        p_recipient_verified: body?.recipientVerified === true,
        p_confirmations: Number(body?.confirmations || 0),
        p_admin_note: typeof body?.note === "string" ? body.note.slice(0, 1000) : null,
      });
      if (error) return reply({ error: error.message }, 400);
      return reply({ ok: true, data });
    }

    return reply({ error: "Acción no permitida" }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Error interno" }, 400);
  }
});
