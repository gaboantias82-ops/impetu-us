import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json({ error: "Sesión no válida." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "Configuración del servidor incompleta." }, 500);

    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "La sesión expiró. Abre nuevamente Ímpetu US desde Telegram." }, 401);

    const body = await req.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const socialActions = new Set(["social_dashboard","leaderboard","referral_attach","alliance_create","alliance_join","alliance_leave","alliance_disband","market_list","market_cancel","market_buy_listing"]);
    const allowed = new Set(["load", "save_progress", "work_start", "work_cancel", "work_complete", "business_buy", "business_upgrade", "business_collect", "special_buy", "mission_claim", "event_claim", "market_buy", "market_chest_open", "market_collection_claim", "market_style_buy", "market_evolve", ...socialActions]);
    if (!allowed.has(action)) return json({ error: "Acción no permitida." }, 400);
    const payload = body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
    const requestId = action === "load" || action === "save_progress" ? null : body?.requestId;
    if (requestId !== null && (typeof requestId !== "string" || requestId.length > 100)) {
      return json({ error: "Identificador de operación no válido." }, 400);
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: player, error: playerError } = await admin
      .from("players").select("id,status").eq("auth_user_id", userData.user.id).maybeSingle();
    if (playerError || !player || player.status !== "active") return json({ error: "No se encontró una cuenta de jugador activa." }, 403);

    const { data, error } = socialActions.has(action)
      ? await admin.rpc("impetu_social_action", { p_player_id: player.id, p_action: action, p_payload: payload })
      : await admin.rpc("impetu_game_action", {
          p_player_id: player.id,
          p_action: action,
          p_payload: payload,
          p_request_id: requestId,
        });
    if (error) {
      const status = /Saldo insuficiente|energía suficiente|ya reclam|ya está adquirido|aún no completad|construido|ingresos para cobrar/i.test(error.message) ? 409 : 400;
      return json({ error: error.message }, status);
    }
    return json({ ok: true, data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Error interno." }, 400);
  }
});