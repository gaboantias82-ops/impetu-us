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
    const allowed = new Set(["load", "save_progress", "work_start", "work_cancel", "work_complete", "business_buy", "business_upgrade", "special_buy", "market_buy", "market_collection_claim", "market_style_buy", "market_evolve", "profile_summary", "empire_status", "empire_toggle", "empire_collect", "auction_feed", "auction_list", "auction_bid", ...socialActions]);
    if (!allowed.has(action)) return json({ error: "Acción no permitida." }, 400);
    const submittedPayload = body?.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
    // Progress is written only by trusted game RPCs; browser save_progress cannot overwrite XP, streaks, badges or history.
    const payload = action === "save_progress" ? {} : submittedPayload;
    const requestId = new Set(["load", "save_progress", "auction_feed", "profile_summary", "social_dashboard", "leaderboard", "empire_status"]).has(action) ? null : body?.requestId;
    if (action === "market_buy" && /^(chest_|key_)/.test(String(payload?.id || ""))) return json({ error: "Los cofres y las llaves fueron retirados del juego." }, 400);
    if (requestId !== null && (typeof requestId !== "string" || requestId.length > 100)) {
      return json({ error: "Identificador de operación no válido." }, 400);
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: player, error: playerError } = await admin
      .from("players").select("id,status,telegram_id,username,display_name,created_at").eq("auth_user_id", userData.user.id).maybeSingle();
    if (playerError || !player || player.status !== "active") return json({ error: "No se encontró una cuenta de jugador activa." }, 403);

    const readOnlyActions = new Set(["load", "save_progress", "auction_feed", "profile_summary", "social_dashboard", "leaderboard", "empire_status"]);
    const rateBuckets = [
      { key: `game:all:${player.id}`, max: 180, seconds: 300 },
      ...(!readOnlyActions.has(action) ? [{ key: `game:write:${player.id}`, max: 60, seconds: 300 }] : []),
    ];
    for (const bucket of rateBuckets) {
      const { data: limitRows, error: limitError } = await admin.rpc("impetu_check_rate_limit", {
        p_bucket_key: bucket.key,
        p_max_requests: bucket.max,
        p_window_seconds: bucket.seconds,
      });
      if (limitError) return json({ error: "No se pudo validar el límite de solicitudes. Inténtalo nuevamente." }, 503);
      const limit = Array.isArray(limitRows) ? limitRows[0] : limitRows;
      if (!limit?.allowed) {
        return new Response(JSON.stringify({ error: "Has realizado demasiadas solicitudes. Espera un momento e inténtalo de nuevo." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(limit?.retry_after_seconds || 60), "Cache-Control": "no-store" },
        });
      }
    }

    if (action === "profile_summary") {
      const [walletResult, stateResult, workResult, missionResult, expertResult] = await Promise.all([
        admin.from("wallets").select("balance_us").eq("player_id", player.id).maybeSingle(),
        admin.from("game_states").select("energy,xp,streak,best_streak,best_score,last_work_date,daily_date,daily_done,state_data").eq("player_id", player.id).maybeSingle(),
        admin.from("ledger_entries").select("id", { count: "exact", head: true }).eq("player_id", player.id).eq("entry_type", "work_reward"),
        admin.from("ledger_entries").select("id", { count: "exact", head: true }).eq("player_id", player.id).in("entry_type", ["mission_reward","event_reward"]),
        admin.from("ledger_entries").select("id", { count: "exact", head: true }).eq("player_id", player.id).eq("entry_type", "work_reward").ilike("description", "%Trabajo experto%"),
      ]);
      const queryError = walletResult.error || stateResult.error || workResult.error || missionResult.error || expertResult.error;
      if (queryError) return json({ error: "No se pudieron consultar las estadísticas del perfil." }, 500);
      const state = (stateResult.data || {}) as Record<string, any>;
      const stateData = state.state_data && typeof state.state_data === "object" ? state.state_data : {};
      const empireOwned = stateData.empireOwned && typeof stateData.empireOwned === "object" ? stateData.empireOwned : {};
      const specialOwned = stateData.specialOwned && typeof stateData.specialOwned === "object" ? stateData.specialOwned : {};
      const businessCount = Object.values(empireOwned).filter((level) => Number(level) > 0).length
        + Object.values(specialOwned).filter(Boolean).length;
      const workCount = workResult.count || 0;
      const missionCount = missionResult.count || 0;
      const inventory = stateData.marketInventory && typeof stateData.marketInventory === "object" ? stateData.marketInventory : {};
      const inventoryCount = Object.values(inventory).reduce((sum, qty) => sum + Math.max(0, Number(qty) || 0), 0);
      const ownedSpecialCount = Object.values(specialOwned).filter(Boolean).length;
      const recentTasks = Array.isArray(stateData.history) ? stateData.history.slice(-10) : [];
      const latestTask = recentTasks.length ? recentTasks[recentTasks.length - 1] : null;
      const storedBadges = Array.isArray(stateData.badges) ? stateData.badges : [];
      const hasBadge = (id: string) => storedBadges.includes(id);
      const empireOperations = stateData.empireOperations && typeof stateData.empireOperations === "object" ? stateData.empireOperations : {};
      const hasActiveBusiness = Object.values(empireOperations).some((operation: any) => operation && operation.active === true);
      const evolvedItems = Array.isArray(stateData.marketEvolvedItems) ? stateData.marketEvolvedItems : [];
      const badges = [
        { id: "first", earned: workCount >= 1 || hasBadge("first") },
        { id: "five", earned: workCount >= 5 || hasBadge("five") },
        { id: "streak3", earned: Number(state.best_streak || 0) >= 3 || hasBadge("streak3") },
        { id: "expert", earned: (expertResult.count || 0) >= 1 || hasBadge("expert") },
        { id: "streak7", earned: Number(state.best_streak || 0) >= 7 || hasBadge("streak7") },
        { id: "work20", earned: workCount >= 20 || hasBadge("work20") },
        { id: "firstBusiness", earned: Object.values(empireOwned).some((level) => Number(level) > 0) || hasBadge("firstBusiness") },
        { id: "empire5", earned: Object.values(empireOwned).filter((level) => Number(level) > 0).length >= 5 || hasBadge("empire5") },
        { id: "specialOwner", earned: ownedSpecialCount >= 1 || hasBadge("specialOwner") },
        { id: "collector10", earned: inventoryCount >= 10 || hasBadge("collector10") },
        { id: "energyOperator", earned: hasActiveBusiness || hasBadge("energyOperator") },
        { id: "marketEvolved", earned: evolvedItems.length > 0 || hasBadge("marketEvolved") },
      ];
      return json({ ok: true, data: {
        telegram_id: player.telegram_id,
        display_name: player.display_name || player.username || "Jugador",
        username: player.username,
        created_at: player.created_at,
        balance_us: Number(walletResult.data?.balance_us || 0),
        energy: Number(state.energy ?? 100),
        xp: Number(state.xp || 0),
        streak: Number(state.streak || 0),
        best_streak: Number(state.best_streak || 0),
        best_score: Number(state.best_score || 0),
        work_count: workCount,
        mission_count: missionCount,
        business_count: businessCount,
        last_work_date: state.last_work_date,
        last_work_task: typeof stateData.lastWorkTask === "string" && stateData.lastWorkTask
          ? stateData.lastWorkTask
          : (latestTask && typeof latestTask.task === "string" ? latestTask.task : ""),
        recent_tasks: recentTasks,
        daily_done: !!state.daily_done,
        badges,
      }});
    }

    const { data, error } = socialActions.has(action)
      ? await admin.rpc("impetu_social_action", { p_player_id: player.id, p_action: action, p_payload: payload, p_request_id: requestId })
      : action.startsWith("empire_")
        ? await admin.rpc("impetu_empire_operation", { p_player_id: player.id, p_action: action, p_payload: payload, p_request_id: requestId })
        : action.startsWith("auction_")
          ? await admin.rpc("impetu_market_auction_action", { p_player_id: player.id, p_action: action, p_payload: payload, p_request_id: requestId })
          : await admin.rpc("impetu_game_action", {
              p_player_id: player.id,
              p_action: action,
              p_payload: payload,
              p_request_id: requestId,
            });
    if (error) {
      const status = /saldo insuficiente|energía suficiente|ya reclam|ya está adquirido|aún no completad|construido|ingresos para cobrar|jornada no cumple el tiempo mínimo|ya tienes una jornada activa|la sesión de trabajo no es válida|no se puede mejorar este negocio|misión aún no completada|evento aún no completado|no hay artículos disponibles para este cofre|colección aún no completada|ese estilo ya está activo|este artículo no puede evolucionar más|necesitas tres unidades para evolucionar/i.test(error.message) ? 409 : 400;
      return json({ error: error.message }, status);
    }
    return json({ ok: true, data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Error interno." }, 400);
  }
});