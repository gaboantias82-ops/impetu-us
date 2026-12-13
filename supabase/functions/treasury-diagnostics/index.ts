import { createClient } from "npm:@supabase/supabase-js@2";

const PREVIEW_ORIGINS = new Set([
  "https://impetu-us-game-git-feat-treasury-payout-lifecycle-jesustime.vercel.app",
  "https://impetu-us-game-git-lab-impetu-013-laboratorio-jesustime.vercel.app",
]);
const TOKEN = "0x55d398326f99059fF775485246999027B3197955";
const headers = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && PREVIEW_ORIGINS.has(origin) ? origin : [...PREVIEW_ORIGINS][0],
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
});
const reply = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: headers(origin) });

function decodeAbiString(value: string): string {
  const hex = value.toLowerCase().replace(/^0x/, "");
  if (hex.length < 128 || !/^[0-9a-f]+$/.test(hex)) throw new Error("Respuesta ABI inválida del contrato USDT");
  const offset = Number(BigInt("0x" + hex.slice(0, 64)));
  if (!Number.isSafeInteger(offset) || offset < 0 || offset * 2 + 64 > hex.length) throw new Error("Respuesta ABI inválida del contrato USDT");
  const start = offset * 2;
  const length = Number(BigInt("0x" + hex.slice(start, start + 64)));
  if (!Number.isSafeInteger(length) || length < 0 || start + 64 + length * 2 > hex.length) throw new Error("Respuesta ABI incompleta del contrato USDT");
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = Number.parseInt(hex.slice(start + 64 + i * 2, start + 66 + i * 2), 16);
  return new TextDecoder().decode(bytes);
}

async function rpc(url: string, method: string, params: unknown[] = []): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(10000)
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("Tiempo de espera agotado al consultar el RPC");
    throw new Error("No se pudo conectar con el endpoint RPC (revisa URL, red y clave)");
  }
  if (!response.ok) throw new Error("El proveedor RPC respondió HTTP " + response.status);
  let payload: any;
  try { payload = await response.json(); } catch { throw new Error("El RPC devolvió una respuesta que no es JSON válido"); }
  if (payload?.error) {
    const code = Number.isFinite(Number(payload.error.code)) ? " (código " + Number(payload.error.code) + ")" : "";
    throw new Error("El RPC rechazó la consulta" + code + "; revisa la clave, el plan y los permisos");
  }
  if (payload?.result === undefined || payload?.result === null) throw new Error("El RPC no devolvió el resultado solicitado");
  return payload.result;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply({ error: "Método no permitido" }, 405, origin);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) return reply({ error: "Configuración interna de Supabase incompleta" }, 500, origin);

    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!accessToken) return reply({ error: "Sesión no válida" }, 401, origin);

    const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) return reply({ error: "Sesión expirada; vuelve a iniciar sesión" }, 401, origin);

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: admin, error: adminError } = await db.from("admin_users")
      .select("role,is_active").eq("user_id", authData.user.id).maybeSingle();
    if (adminError || !admin?.is_active || !["super_admin", "admin", "finance"].includes(admin.role)) {
      return reply({ error: "Solo tesorería autorizada puede ejecutar este diagnóstico" }, 403, origin);
    }

    const { data: config, error: configError } = await db.from("treasury_config")
      .select("trc20_address,bep20_address,min_trc20_confirmations,min_bep20_confirmations,deposit_intake_enabled,auto_credit_enabled")
      .eq("id", true).single();
    if (configError || !config) return reply({ error: "No se pudo leer la configuración de tesorería" }, 503, origin);

    const tronKey = Deno.env.get("TRONGRID_API_KEY")?.trim() || "";
    const tronBase = (Deno.env.get("TRONGRID_BASE_URL") || "https://api.trongrid.io").trim().replace(/\/+$/, "");
    const bscUrl = Deno.env.get("BSC_RPC_URL")?.trim() || "";
    const result: any = {
      checkedAt: new Date().toISOString(),
      depositsCurrentlyEnabled: Boolean(config.deposit_intake_enabled),
      autoCreditCurrentlyEnabled: Boolean(config.auto_credit_enabled),
      tron: {
        ok: false, keyConfigured: Boolean(tronKey), addressConfigured: Boolean(config.trc20_address),
        minimumConfirmations: config.min_trc20_confirmations
      },
      bsc: {
        ok: false, rpcConfigured: Boolean(bscUrl), addressConfigured: Boolean(config.bep20_address),
        minimumConfirmations: config.min_bep20_confirmations
      }
    };

    if (!tronKey) result.tron.error = "Falta TRONGRID_API_KEY en los secretos del proyecto de pruebas";
    else if (!config.trc20_address) result.tron.error = "Falta la dirección receptora TRC20 en treasury_config";
    else {
      try {
        const baseUrl = new URL(tronBase);
        if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password) throw new Error("TRONGRID_BASE_URL debe ser una URL HTTPS válida");
        let response: Response;
        try {
          response = await fetch(baseUrl.origin + "/walletsolidity/getnowblock", {
            method: "POST",
            headers: { "TRON-PRO-API-KEY": tronKey, "content-type": "application/json" },
            body: "{}",
            signal: AbortSignal.timeout(10000)
          });
        } catch (error) {
          if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("Tiempo de espera agotado al consultar TRONGrid");
          throw new Error("No se pudo conectar con TRONGrid; revisa el endpoint y la red");
        }
        if (!response.ok) throw new Error("TRONGrid respondió HTTP " + response.status + "; revisa la clave API y sus permisos");
        let payload: any;
        try { payload = await response.json(); } catch { throw new Error("TRONGrid devolvió una respuesta no válida"); }
        const height = Number(payload?.block_header?.raw_data?.number);
        if (!Number.isSafeInteger(height) || height < 1) throw new Error("TRONGrid no devolvió una altura de bloque solidificado válida");
        result.tron = { ...result.tron, ok: true, latestSolidifiedBlock: height };
      } catch (error) {
        result.tron.error = error instanceof Error ? error.message : "Error consultando TRONGrid";
      }
    }

    if (!bscUrl) result.bsc.error = "Falta BSC_RPC_URL en los secretos del proyecto de pruebas";
    else if (!config.bep20_address) result.bsc.error = "Falta la dirección receptora BEP20 en treasury_config";
    else {
      try {
        const endpoint = new URL(bscUrl);
        if (endpoint.protocol !== "https:" || !endpoint.hostname) throw new Error("BSC_RPC_URL debe ser un endpoint HTTPS válido");
        const chainId = await rpc(endpoint.toString(), "eth_chainId");
        if (BigInt(String(chainId)) !== 56n) throw new Error("El endpoint respondió en otra red; se requiere BNB Smart Chain mainnet (chainId 56)");
        const [symbolRaw, decimalsRaw, blockRaw] = await Promise.all([
          rpc(endpoint.toString(), "eth_call", [{ to: TOKEN, data: "0x95d89b41" }, "latest"]),
          rpc(endpoint.toString(), "eth_call", [{ to: TOKEN, data: "0x313ce567" }, "latest"]),
          rpc(endpoint.toString(), "eth_blockNumber")
        ]);
        const symbol = decodeAbiString(String(symbolRaw));
        const decimals = Number(BigInt(String(decimalsRaw)));
        const block = Number(BigInt(String(blockRaw)));
        if (symbol.toUpperCase() !== "USDT" || decimals !== 18) throw new Error("El contrato BEP20 consultado no coincide con USDT de 18 decimales");
        if (!Number.isSafeInteger(block) || block < 1) throw new Error("BNB RPC no devolvió una altura de bloque válida");
        result.bsc = { ...result.bsc, ok: true, chainId: 56, token: "USDT", decimals, latestBlock: block };
      } catch (error) {
        result.bsc.error = error instanceof Error ? error.message : "Error consultando BNB Smart Chain";
      }
    }

    const bothNetworksReady = Boolean(result.tron.ok && result.bsc.ok);
    return reply({
      ok: true,
      diagnostics: result,
      bothNetworksReady,
      intakeEnabled: result.depositsCurrentlyEnabled,
      note: "Diagnóstico de solo lectura. No modifica controles, no acredita saldos y no mueve fondos."
    }, 200, origin);
  } catch {
    return reply({ error: "Error interno durante el diagnóstico; consulta los registros del servidor" }, 500, origin);
  }
});