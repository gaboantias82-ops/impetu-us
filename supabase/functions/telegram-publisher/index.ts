import { createClient } from "npm:@supabase/supabase-js@2";

const CHANNELS = {
  payments: "@ImpetuPagos",
  community: "@ImpetuComunidad",
  news: "@ImpetuNoticias",
} as const;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const clean = (value: unknown, max = 4096) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!url || !anon || !service) return reply({ error: "Configuración interna incompleta" }, 500);

    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!accessToken) return reply({ error: "Sesión requerida" }, 401);

    const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) return reply({ error: "Sesión expirada; inicia sesión otra vez" }, 401);

    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: admin, error: adminError } = await db.from("admin_users")
      .select("role,is_active").eq("user_id", authData.user.id).maybeSingle();
    if (adminError || !admin?.is_active || !["super_admin", "admin", "finance"].includes(admin.role)) {
      return reply({ error: "Acceso denegado: cuenta sin permisos administrativos" }, 403);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return reply({ error: "Solicitud inválida" }, 400);
    const action = clean(body.action, 32);

    if (action === "list") {
      const { data, error } = await db.from("telegram_publication_log")
        .select("id,channel,message_text,payload,status,created_at,published_at,error_message,telegram_message_id")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return reply({ ok: true, publications: data || [] });
    }

    if (action === "create_draft") {
      const channel = clean(body.channel, 20) as keyof typeof CHANNELS;
      if (!Object.hasOwn(CHANNELS, channel)) return reply({ error: "Canal no válido" }, 400);
      if (channel === "payments" && !["super_admin", "admin", "finance"].includes(admin.role)) return reply({ error: "Permisos insuficientes para comprobantes de pago" }, 403);
      if (channel !== "payments" && !["super_admin", "admin"].includes(admin.role)) return reply({ error: "Solo administradores pueden publicar anuncios y noticias" }, 403);
      let message = clean(body.message_text, 4096);
      let payload: Record<string, unknown> = {};

      if (channel === "payments") {
        const payment = body.payment && typeof body.payment === "object" ? body.payment : {};
        const amount = Number((payment as Record<string, unknown>).amount);
        const network = clean((payment as Record<string, unknown>).network, 8);
        const txid = clean((payment as Record<string, unknown>).txid, 128);
        const paymentDate = clean((payment as Record<string, unknown>).date, 10);
        if (body.payment_confirmed !== true) return reply({ error: "Confirma que la transferencia ya fue realizada manualmente" }, 400);
        if (!Number.isFinite(amount) || amount < 0.01 || amount > 1000000000) return reply({ error: "Importe de pago inválido" }, 400);
        if (!["TRC20", "BEP20"].includes(network)) return reply({ error: "Red no válida" }, 400);
        if (!/^[a-fA-F0-9]{64}$/.test(txid)) return reply({ error: "El TXID debe contener 64 caracteres hexadecimales" }, 400);
        const parsedPaymentDate = new Date(paymentDate + "T00:00:00Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) || Number.isNaN(parsedPaymentDate.getTime()) || parsedPaymentDate.toISOString().slice(0, 10) !== paymentDate) return reply({ error: "Fecha de pago inválida" }, 400);
        payload = { amount, network, txid, date: paymentDate };
        message = [
          "✓ PAGO COMPROBADO · ÍMPETU US",
          "",
          "Importe: " + amount.toFixed(2) + " USDT",
          "Fecha: " + paymentDate,
          "Red: " + network,
          "TXID: " + txid,
          "",
          "Verifica la transacción directamente en el explorador de la red.",
        ].join("\n");
      }
      if (!message || message.length > 4096) return reply({ error: "El mensaje debe tener entre 1 y 4096 caracteres" }, 400);
      const idempotencyKey = clean(body.idempotency_key, 80);
      if (!/^[a-zA-Z0-9_-]{16,80}$/.test(idempotencyKey)) return reply({ error: "Clave de operación inválida" }, 400);

      const { data: created, error } = await db.from("telegram_publication_log").insert({
        channel, message_text: message, payload, status: "draft",
        idempotency_key: idempotencyKey, created_by: authData.user.id,
      }).select("id,channel,message_text,payload,status,created_at").single();
      if (error?.code === "23505") {
        const { data: existing } = await db.from("telegram_publication_log")
          .select("id,channel,message_text,payload,status,created_at")
          .eq("idempotency_key", idempotencyKey).maybeSingle();
        if (existing) return reply({ ok: true, publication: existing, duplicate_request: true });
      }
      if (error) throw error;
      return reply({ ok: true, publication: created });
    }

    if (action === "publish") {
      const id = clean(body.id, 64);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Identificador inválido" }, 400);
      if (body.confirm_publish !== true) return reply({ error: "Falta la confirmación explícita de publicación" }, 400);

      const { data: draft, error: readError } = await db.from("telegram_publication_log")
        .select("id,channel,message_text,payload,status").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!draft) return reply({ error: "Borrador no encontrado" }, 404);
      if (draft.status !== "draft") return reply({ error: "Este borrador ya fue procesado y no puede enviarse otra vez" }, 409);
      if (draft.channel !== "payments" && !["super_admin", "admin"].includes(admin.role)) return reply({ error: "Solo administradores pueden publicar en este canal" }, 403);

      if (Deno.env.get("TELEGRAM_PUBLISHING_ENABLED") !== "I_AUTHORIZE_IMPETU_TELEGRAM_PUBLISHING") return reply({ error: "Publicación desactivada en este entorno. El borrador permanece guardado." }, 503);
      const token = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim() || "";
      const chatId = CHANNELS[draft.channel as keyof typeof CHANNELS];
      if (!token) return reply({ error: "Falta configurar TELEGRAM_BOT_TOKEN en los secretos de Supabase" }, 503);
      if (!chatId) return reply({ error: "Canal no configurado" }, 503);

      const { data: claimed, error: claimError } = await db.from("telegram_publication_log")
        .update({ status: "publishing", error_code: null, error_message: null })
        .eq("id", id).eq("status", "draft")
        .select("id").maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) return reply({ error: "El borrador ya está siendo procesado o fue publicado" }, 409);

      let telegramResponse: Response;
      try {
        telegramResponse = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: draft.message_text, disable_web_page_preview: true }),
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        await db.from("telegram_publication_log").update({
          status: "uncertain", error_code: "NETWORK_UNCERTAIN",
          error_message: "No se pudo confirmar la respuesta de Telegram. No reintentar automáticamente.",
        }).eq("id", id).eq("status", "publishing");
        return reply({ error: "Resultado incierto: revisa el canal antes de cualquier nuevo intento. El sistema bloqueó el reenvío automático." }, 502);
      }

      const telegramData = await telegramResponse.json().catch(() => null);
      if (!telegramResponse.ok || telegramData?.ok !== true) {
        await db.from("telegram_publication_log").update({
          status: "failed", error_code: String(telegramData?.error_code || telegramResponse.status),
          error_message: clean(telegramData?.description || "Telegram rechazó el mensaje", 500),
        }).eq("id", id).eq("status", "publishing");
        return reply({ error: "Telegram rechazó la publicación. El borrador quedó marcado como fallido." }, 502);
      }

      const messageId = Number(telegramData?.result?.message_id);
      const { error: updateError } = await db.from("telegram_publication_log").update({
        status: "published", telegram_message_id: Number.isSafeInteger(messageId) ? messageId : null,
        telegram_chat_id: chatId, published_at: new Date().toISOString(),
      }).eq("id", id).eq("status", "publishing");
      if (updateError) {
        return reply({ error: "Telegram confirmó el envío, pero falló el registro final. No reintentar; comprueba el canal y el registro." }, 500);
      }
      return reply({ ok: true, message: "Publicación enviada y registrada.", telegram_message_id: messageId });
    }

    return reply({ error: "Acción no reconocida" }, 400);
  } catch {
    return reply({ error: "Error interno del módulo de comunicaciones. Consulta los registros del servidor." }, 500);
  }
});
