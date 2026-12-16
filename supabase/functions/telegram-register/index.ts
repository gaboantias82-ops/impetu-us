import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(keyBytes: Uint8Array, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
}

async function verifyTelegramInitData(initData: string, botToken: string) {
  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash) throw new Error("Telegram initData no contiene hash.");

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 30 || now - authDate > 86400) {
    throw new Error("La sesión de Telegram expiró. Cierra y vuelve a abrir el juego.");
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== "hash")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const calculatedHash = hex(await hmac(new Uint8Array(secretKey), dataCheckString));
  if (calculatedHash.length !== receivedHash.length) throw new Error("Firma de Telegram inválida.");
  let diff = 0;
  for (let i = 0; i < calculatedHash.length; i++) {
    diff |= calculatedHash.charCodeAt(i) ^ receivedHash.toLowerCase().charCodeAt(i);
  }
  if (diff !== 0) throw new Error("Firma de Telegram inválida.");

  const rawUser = params.get("user");
  if (!rawUser) throw new Error("Telegram no proporcionó el usuario.");
  const user = JSON.parse(rawUser);
  if (!user?.id) throw new Error("Identidad de Telegram incompleta.");
  return user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const body = await req.json();
    if (typeof body?.initData !== "string" || !body.initData) {
      return json({ error: "Falta la información de inicio de Telegram." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
    if (!supabaseUrl || !serviceKey || !botToken) {
      return json({ error: "Faltan secretos del servidor. Configura las variables de entorno de la función." }, 500);
    }

    const telegramUser = await verifyTelegramInitData(body.initData, botToken);
    const telegramIdText = String(telegramUser.id);
    const telegramId = Number(telegramUser.id);
    if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
      throw new Error("El ID de Telegram no es válido.");
    }
    const displayName = [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ").trim()
      || telegramUser.username || "Jugador";
    const email = `tg${telegramIdText}@users.impetu.invalid`;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: rateRows, error: rateError } = await admin.rpc("impetu_check_rate_limit", {
      p_bucket_key: `telegram:register:${telegramIdText}`,
      p_max_requests: 10,
      p_window_seconds: 900,
    });
    if (rateError) return json({ error: "No se pudo validar el límite de acceso. Inténtalo nuevamente." }, 503);
    const rate = Array.isArray(rateRows) ? rateRows[0] : rateRows;
    if (!rate?.allowed) {
      return new Response(JSON.stringify({ error: "Demasiados intentos de acceso. Espera antes de volver a abrir Ímpetu US." }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rate?.retry_after_seconds || 900), "Cache-Control": "no-store" },
      });
    }

    let authUserId: string | null = null;
    const { data: existingPlayer, error: lookupError } = await admin
      .from("players")
      .select("auth_user_id")
      .eq("telegram_id", telegramId)
      .maybeSingle();
    if (lookupError) throw new Error(`No se pudo consultar el jugador: ${lookupError.message}`);

    if (existingPlayer?.auth_user_id) {
      authUserId = existingPlayer.auth_user_id;
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { telegram_id: telegramIdText, provider: "telegram" },
      });

      if (createError) {
        // Recover a previously created auth user if a prior request stopped before linking it.
        const { data: users, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (listError) throw createError;
        const recovered = users.users.find((u) => u.email === email);
        if (!recovered) throw createError;
        authUserId = recovered.id;
      } else {
        authUserId = created.user.id;
      }
    }

    const { data: registrationRows, error: registrationError } = await admin.rpc(
      "register_telegram_player",
      {
        p_telegram_id: telegramId,
        p_username: telegramUser.username ?? null,
        p_display_name: displayName,
        p_auth_user_id: authUserId,
      },
    );
    if (registrationError) throw new Error(`No se pudo registrar al jugador: ${registrationError.message}`);

    const registration = Array.isArray(registrationRows) ? registrationRows[0] : registrationRows;
    if (!registration?.auth_user_id) throw new Error("No se pudo confirmar la identidad de la cuenta.");

    const { data: authRecord, error: authRecordError } = await admin.auth.admin.getUserById(registration.auth_user_id);
    if (authRecordError || !authRecord.user?.email) throw new Error("No se pudo preparar el acceso seguro a la cuenta.");

    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: authRecord.user.email,
    });
    if (linkError || !link.properties?.hashed_token) {
      throw new Error("No se pudo crear la sesión segura. Inténtalo de nuevo.");
    }

    return json({
      email: authRecord.user.email,
      token_hash: link.properties.hashed_token,
      player_id: registration.player_id,
      display_name: displayName,
      telegram_id: telegramIdText,
      balance_us: Number(registration.balance_us ?? 0),
      is_new_player: Boolean(registration.is_new_player),
      welcome_credit_us: registration.is_new_player ? 500 : 0,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Error interno de registro." }, 400);
  }
});