# ÍMPETU US — Supabase oficial

Este repositorio contiene la aplicación del juego y las operaciones de servidor conectadas al proyecto oficial de Supabase.

## Arquitectura actual

- **Proyecto oficial:** `impetu-us` (región `us-east-1`).
- **Telegram:** `telegram-register` valida la firma de Telegram WebApp `initData`, crea o recupera la identidad Auth y enlaza el jugador.
- **Bono de bienvenida:** el RPC `register_telegram_player` entrega 500 US únicamente cuando crea un jugador nuevo. No vuelve a bonificar cuentas existentes.
- **API del juego:** `game-api` valida la sesión de Supabase y resuelve las acciones mediante RPC de servidor.
- **Economía del juego:** `impetu_game_action` mantiene saldo, energía, recompensas, negocios, misiones y mercado interno en el servidor.
- **Comunidad:** `impetu_social_action` gestiona referidos, alianzas, clasificación y mercado entre jugadores.
- **Seguridad:** las operaciones privilegiadas se ejecutan con el rol de servidor; las funciones RPC económicas no están disponibles para `anon` ni `authenticated`.

## Funciones sociales

- Referidos: 100 US para el referente y el invitado cuando el invitado realiza su primera actividad recompensada elegible. Un depósito no califica.
- Alianzas: crear, unirse, salir como miembro y cerrar como líder.
- Clasificación global: orden por experiencia, saldo y antigüedad.
- Mercado entre jugadores: reserva del artículo al publicar, devolución al cancelar, transferencia al comprar y comisión del 5% en US internos.

## Monetización: alcance actual

Las tablas de patrocinadores y saldos externos son únicamente la base técnica. No hay proveedor de ofertas conectado, no se procesan pagos externos ni se envían retiros automáticos. El saldo **US** del juego y el saldo real **USDT** se contabilizan por separado. La conversión de US a USDT solo podrá habilitarse cuando se aprueben las reglas de elegibilidad, respaldo, cumplimiento y pagos; no está activa por esta base técnica.

## Migraciones

Las migraciones versionadas documentan la base existente y los cambios aditivos:
- `20261209000100_initial_schema.sql` y `20261209000200_compat_existing_schema.sql`: estructura base y compatibilidad con las tablas históricas.
- `20261209000300_telegram_registration.sql`: registro seguro de Telegram.
- `20261210000100_sponsor_monetization_foundation.sql`: tablas de patrocinadores y contabilidad externa, sin activar pagos.
- `20261210000200_social_multiplayer_systems.sql`: referidos, alianzas, clasificación y mercado.
- `20261210000300_game_action_rpc.sql`: definición endurecida de la RPC del juego.
- `20261210000400_query_indexes_security.sql`: índices y permisos de servidor.
- `20261210000500_welcome_bonus_new_players_only.sql`: bono de 500 US solo para cuentas nuevas.
- `20261210000600_remove_duplicate_ledger_index.sql`: elimina un índice duplicado.
- `20261210000700_usdt_deposit_foundation.sql`: crea configuración de tesorería y normaliza solicitudes de depósito; intake y auto-crédito permanecen desactivados.
- `20261210000800_blockchain_verified_deposits.sql`: exige evidencia on-chain de TRONGrid/BSC RPC y guarda la prueba de verificación.

Antes de aplicar cambios en producción, revisar el esquema y el historial remoto. No aplicar una estructura inicial sobre una base existente sin comprobar compatibilidad y respaldo.

## Secretos y configuración

- `TELEGRAM_BOT_TOKEN` permanece en los secretos de la Edge Function `telegram-register`.
- `SUPABASE_SERVICE_ROLE_KEY` permanece solo en el entorno de servidor.
- `supabase-config.js` contiene únicamente la URL pública y la clave publicable del proyecto oficial.
- Nunca subir tokens, contraseñas, claves secretas ni credenciales de pago al repositorio o al navegador.

## Tesorería USDT (prelanzamiento; no desplegar todavía)

- Edge Function: `deposit-api`. La aprobación consulta el TXID desde el servidor; el navegador no puede enviar banderas de verificación.
- TRON: verifica recibo solidificado, resultado exitoso, evento `Transfer`, contrato TRC-20 USDT, destinatario, importe y confirmaciones.
- BNB Smart Chain: verifica chain ID 56, recibo exitoso, bloque canónico (protección frente a reorganización), evento `Transfer`, contrato USDT BEP20, destinatario, importe y confirmaciones.
- El contrato TRON por defecto es `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`; el contrato BEP20 por defecto es Binance-Peg USDT `0x55d398326f99059fF775485246999027B3197955`. Confirmar el token exacto de BingX y volver a contrastar ambos contratos antes de habilitar ingresos.
- Variables secretas de la función: `TRONGRID_API_KEY`, `BSC_RPC_URL`. Opcional: `TRONGRID_BASE_URL`. Los contratos de token están fijados en código y en la migración para evitar sustituciones accidentales. Nunca colocar estas claves en el frontend.
- Panel privado: `/admin/treasury.html`. Incluye controles de recepción/auto-crédito, direcciones y confirmaciones, resumen de billeteras USDT, cola de depósitos y supervisión de retiros abiertos (solo lectura para retiros). Requiere una cuenta Supabase Auth existente y un registro activo en `admin_users` con rol `super_admin`, `admin` o `finance`. No se debe inventar el UUID: se obtiene del usuario Auth real al preparar el despliegue.
- Las migraciones 007 y 008 son código fuente únicamente.
Aplicarlas primero en staging tras respaldar y comparar el esquema remoto. Desplegar la función solo después de configurar secrets y registrar al administrador.
- Prueba local del verificador (sin fondos reales ni llamadas externas): `deno test --allow-env supabase/functions/deposit-api/blockchain_test.ts`.
- `deposit_intake_enabled=false` y `auto_credit_enabled=false` se mantienen como valores por defecto. No activar depósitos ni auto-crédito hasta completar pruebas con transacciones públicas históricas y pruebas controladas.
- La función no firma ni envía transacciones, no necesita claves privadas ni custodia llaves de billeteras. Solo lee blockchain y, tras revisión autorizada, registra el depósito USDT en la contabilidad separada.
