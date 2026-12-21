import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const fail = (message) => {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
};
const pass = (message) => console.log(`PASS: ${message}`);
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const required = [
  "index.html",
  "style.css",
  "app.js",
  "telegram-auth.js",
  "withdrawals.js",
  "supabase-config.js",
  "tesoreria.html",
  "treasury-panel.js",
  "treasury-panel.css",
  "supabase/functions/deposit-api/index.ts",
  "supabase/functions/deposit-api/blockchain.ts",
  "supabase/functions/treasury-diagnostics/index.ts",
];
for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) fail(`Falta archivo requerido: ${file}`);
}
if (process.exitCode) process.exit(1);
pass("Archivos principales presentes");

const html = read("index.html");
const appSource = read("app.js");
const css = read("style.css");
if (!html.includes("style.css?v=20261216-impetu03728")) {
  fail("La hoja de estilos debe usar la clave de caché del checkpoint vigente");
}
if (!process.exitCode) pass("La hoja de estilos usa la clave de caché vigente");
if (!html.includes("app.js?v=20261221-impetu0387-global-rank")) {
  fail("El bundle principal debe usar la clave de caché del checkpoint vigente");
}
if (!process.exitCode) pass("El bundle principal usa la clave de caché vigente");
if (!appSource.includes('id="marketLeaderboardRows"') ||
    !appSource.includes('async function loadMarketLeaderboard()') ||
    !appSource.includes('socialAction("leaderboard")') ||
    appSource.includes("La clasificación entre jugadores se activará al conectar cuentas y servidor.")) {
  fail("Mercado debe consultar y mostrar la clasificación global desde el servidor");
}
if (!process.exitCode) pass("Mercado muestra la clasificación global conectada al servidor");
if (!appSource.includes('retiros:"Centro de retiros. Las solicitudes están habilitadas y los pagos se gestionan manualmente desde Tesorería tras su revisión."')) {
  fail("La navegación de Retiros no debe mostrar el aviso obsoleto de pagos desactivados");
}
if (!process.exitCode) pass("Retiros informa correctamente que las solicitudes están habilitadas y el pago es manual");

if (html.includes("sin compras ni recargas") || html.includes("<b>Sin recargas</b>")) {
  fail("El Centro de Energía no debe descartar el modelo híbrido de recargas");
}
if (!html.includes("REGENERACIÓN GRATUITA + RECARGA PREMIUM")) {
  fail("El Centro de Energía debe distinguir regeneración gratuita y el nuevo paquete premium");
}
if (!process.exitCode) pass("El Centro de Energía refleja el modelo híbrido sin activar cobros");
if (!html.includes('id="energyPackPreviewButton"') || !html.includes("+100") || !html.includes("1 USDT") ||
    !html.includes('id="energyPurchaseSubmitButton" disabled') || !html.includes("Cargando dirección BEP20 y estado de recepción…")) {
  fail("El paquete de energía debe mostrar 100 puntos por 1 USDT en modo de prueba sin cobro");
}
if (!appSource.includes('byId("energyPackPreviewButton")?.addEventListener("click"') ||
    !appSource.includes('preview.hidden=!preview.hidden')) {
  fail("La vista previa del paquete de energía debe poder abrirse y cerrarse");
}
if (!css.includes("@keyframes energyCoreFloat") || !css.includes("@media(prefers-reduced-motion:reduce)")) {
  fail("La animación del núcleo debe respetar la preferencia de movimiento reducido");
}
if (!process.exitCode) pass("Paquete de 100 puntos por 1 USDT con vista previa sin cobro y animaciones accesibles");
if (!html.includes('id="copyPurchaseAddressButton"') || !html.includes("COPIAR DIRECCIÓN") ||
    !appSource.includes('byId("copyPurchaseAddressButton")?.addEventListener("click"') ||
    !read("withdrawals.js").includes('copyAddressButton.disabled=!/^0x[0-9a-fA-F]{40}$/.test')) {
  fail("La dirección BEP20 debe tener botón de copia y habilitarse solo cuando la dirección sea válida");
}
if (!css.includes(".purchase-address-wrap") || !css.includes(".copy-address-button")) {
  fail("La dirección BEP20 debe tener un diseño legible y un botón de copia visible");
}
if (!process.exitCode) pass("Dirección BEP20 visible, copiable y habilitada solo tras cargar una dirección válida");
if (html.includes("<strong>US · saldo interno</strong>") || html.includes("Se utiliza para inversiones, mejoras y progreso dentro de ÍMPETU US.")) {
  fail("La moneda US no debe describirse como saldo exclusivamente interno");
}
if (!html.includes("<strong>US · saldo ÍMPETU</strong>")) {
  fail("La economía debe identificar US como la unidad de cuenta ÍMPETU");
}
if (!process.exitCode) pass("La descripción de US conserva la conversión elegible");
const localScripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
  .map((match) => match[1])
  .filter((src) => !/^(https?:)?\/\//i.test(src) && !src.startsWith("data:"));
for (const src of localScripts) {
  const localPath = decodeURIComponent(src.split("?")[0].replace(/^\.\//, ""));
  if (!fs.existsSync(path.join(root, localPath))) fail(`Script local no encontrado: ${src}`);
}
const localStyles = [...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+\.css(?:\?[^"']*)?)["'][^>]*>/gi)]
  .map((match) => match[1])
  .filter((href) => !/^(https?:)?\/\//i.test(href));
for (const href of localStyles) {
  const localPath = decodeURIComponent(href.split("?")[0].replace(/^\.\//, ""));
  if (!fs.existsSync(path.join(root, localPath))) fail(`Hoja CSS local no encontrada: ${href}`);
}
if (!process.exitCode) pass("Referencias locales de scripts y estilos válidas");

if (!appSource.includes('document.querySelector(".profile-entry-avatar")') ||
    appSource.includes('document.querySelector(".avatar")')) {
  fail("La inicial del perfil debe actualizar el elemento vigente del encabezado");
}
if (!process.exitCode) pass("El avatar del encabezado usa el selector vigente y tolera ausencia del nodo");

if (!appSource.includes("window.IMPETU_API(action,payload,requestId())")) {
  fail("Las operaciones sociales deben enviar un identificador idempotente al servidor");
}
if (!process.exitCode) pass("Las operaciones sociales envían identificadores idempotentes");

const gameApiSource = read("supabase/functions/game-api/index.ts");
if (appSource.includes('data-mk-tab="subastas"') || appSource.includes("loadMarketAuctions") ||
    gameApiSource.includes('"auction_list"') || gameApiSource.includes('"auction_bid"') ||
    gameApiSource.includes('startsWith("auction_")') || !gameApiSource.includes('if (action === "auction_feed") return json({ ok: true, data: { auctions: [] } });')) {
  fail("La sala de subastas debe permanecer retirada de la interfaz y de la API pública del juego");
}
if (!process.exitCode) pass("La sala de subastas permanece retirada del juego");
if (!appSource.includes('if (action !== "trabajar" && running) void finishArcade(false);')) {
  fail("Salir de Trabajo debe cancelar la sesión activa sin recompensas");
}
if (!process.exitCode) pass("Salir de Trabajo cierra la sesión activa del minijuego");


const config = read("supabase-config.js");
if (!config.includes('environment: "production"') || !config.includes('environment: "staging"')) {
  fail("La configuración debe distinguir producción y staging");
}
if (!config.includes("productionHosts.has(window.location.hostname)")) {
  fail("La selección del entorno debe depender de una lista explícita de hosts de producción");
}
if (/service[_-]?role\s*[:=]\s*["\x27][^"\x27]{12,}/i.test(config) || /(?:TRONGRID_API_KEY|BSC_RPC_URL|PRIVATE_KEY)\s*[:=]\s*["\x27][^"\x27]{8,}/i.test(config)) {
  fail("Se detectó una referencia a credenciales privadas en la configuración del navegador");
}
if (!process.exitCode) pass("Separación de entornos y comprobación básica de secretos");

const scripts = ["app.js", "telegram-auth.js", "withdrawals.js", "supabase-config.js", "admin/treasury.js"];
for (const file of scripts) {
  if (!fs.existsSync(path.join(root, file))) {
    if (file === "admin/treasury.js") continue;
    fail(`No se puede revisar sintaxis: ${file}`);
  }
}
if (!process.exitCode) pass("Archivos JavaScript principales localizados");

const withdrawalSource = read("withdrawals.js");
if (!appSource.includes('dispatchEvent(new Event("impetu:withdrawals-open"))')) {
  fail("La navegación no notifica la apertura de Retiros");
}
if (!withdrawalSource.includes('window.addEventListener("impetu:withdrawals-open"') ||
    !withdrawalSource.includes("!accountReady || !withdrawalsOpened")) {
  fail("Retiros no está protegido para esperar autenticación y apertura explícita");
}
if (!process.exitCode) pass("Retiros carga datos solo después de autenticación y apertura");
if (!withdrawalSource.includes('const view = $("withdrawalsView");') ||
    !withdrawalSource.includes("view && !view.hidden && !loadBusy")) {
  fail("El refresco periódico de tesorería debe detenerse cuando Retiros no está visible");
}
if (!process.exitCode) pass("El refresco periódico de Retiros solo ocurre con su panel visible");
if (!appSource.includes('if(views.negocios && !views.negocios.hidden) renderEmpire();')) {
  fail("El renderizado del Imperio debe limitarse a su panel visible");
}
if (!process.exitCode) pass("El Imperio evita renderizado pesado mientras permanece cerrado");
const treasuryDiagnostics = read("supabase/functions/treasury-diagnostics/index.ts");
if (!treasuryDiagnostics.includes("https://impetu-us-game-git-lab-impetu-013-laboratorio-jesustime.vercel.app")) {
  fail("La función de diagnóstico de tesorería no permite el origen del laboratorio");
}
if (!process.exitCode) pass("CORS de diagnóstico de tesorería incluye el laboratorio aislado");
if (!treasuryDiagnostics.includes("https://impetu-us-game-po7527qkh-jesustime.vercel.app")) {
  fail("La función de diagnóstico de tesorería no permite la preview 0382");
}
if (!process.exitCode) pass("CORS de diagnóstico de tesorería incluye la preview 0382");


const treasuryHtml = read("tesoreria.html");
const treasuryJs = read("treasury-panel.js");
const depositApi = read("supabase/functions/deposit-api/index.ts");
const blockchain = read("supabase/functions/deposit-api/blockchain.ts");
if (!treasuryHtml.includes("BEP20 · BNB SMART CHAIN") ||
    !treasuryHtml.includes('id="loginForm"') ||
    !treasuryHtml.includes('id="tab-audit"')) {
  fail("El panel privado debe exponer login, operación BEP20 y auditoría");
}
if (!treasuryJs.includes('api("treasury_audit")') ||
    !treasuryJs.includes('api("payout_queue")') ||
    !treasuryJs.includes('api("deposit_queue")')) {
  fail("Tesorería debe cargar auditoría, depósitos y retiros desde la API protegida");
}
if (!depositApi.includes('const adminActions') ||
    !depositApi.includes('from("admin_users")') ||
    !depositApi.includes('"treasury_audit"') ||
    !depositApi.includes('network !== "BEP20"')) {
  fail("La API financiera debe verificar rol administrativo y limitar nuevas operaciones a BEP20");
}
if (!/!==\s*56n/.test(blockchain) ||
    !blockchain.includes('eth_getTransactionReceipt') ||
    !blockchain.includes('eth_getBlockByNumber') ||
    !blockchain.includes('"finalized"') ||
    !blockchain.includes("input.sender") ||
    !blockchain.includes("log.topics?.[1]") ||
    !depositApi.includes("sender: cfg.bep20_address")) {
  fail("La verificación BEP20 debe validar BNB mainnet, recibo y bloque finalizado");
}
if (!process.exitCode) pass("Tesorería privada, auditoría, depósitos y retiros BEP20 con verificación de cadena");
const energyApiSource = read("supabase/functions/energy-api/index.ts");
const energyMigration = read("supabase/migrations/20261220050000_complete_energy_purchase_pipeline_bep20.sql");
if (!treasuryHtml.includes('id="tab-energy"') ||
    !treasuryHtml.includes('id="energyPurchaseToggle"') ||
    !treasuryJs.includes('energy_purchase_admin_queue') ||
    !treasuryJs.includes('energy_purchase_admin_set_intake') ||
    !energyApiSource.includes('energy_purchase_admin_set_intake') ||
    !energyApiSource.includes('energy_purchase_info') ||
    !energyApiSource.includes('energy_purchase_submit') ||
    !energyMigration.includes('create table if not exists public.energy_purchase_requests') ||
    !energyMigration.includes('impetu_review_energy_purchase') ||
    !energyMigration.includes('impetu_claim_purchased_energy')) {
  fail("Las compras de energía deben contar con recepción, cola de Tesorería, verificación BEP20 y reserva acreditable");
}
if (!process.exitCode) pass("Compras de energía BEP20 conectadas con Tesorería y aprobación manual");


if (process.exitCode) {
  console.error("Laboratorio: smoke checks fallidos. No aprobar ni desplegar.");
} else {
  console.log("Laboratorio: smoke checks completados. Esto no sustituye las pruebas reales en Telegram.");
}
