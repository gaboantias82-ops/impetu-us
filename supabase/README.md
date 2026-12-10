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

Las tablas de patrocinadores y saldos externos son únicamente la base técnica. No hay proveedor de ofertas conectado, no se procesan pagos externos ni se envían retiros automáticos. La moneda interna **US** no equivale a USD, USDT ni USDC y no debe presentarse como dinero retirable hasta que exista un sistema de respaldo, cumplimiento y pagos aprobado.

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

Antes de aplicar cambios en producción, revisar el esquema y el historial remoto. No aplicar una estructura inicial sobre una base existente sin comprobar compatibilidad y respaldo.

## Secretos y configuración

- `TELEGRAM_BOT_TOKEN` permanece en los secretos de la Edge Function `telegram-register`.
- `SUPABASE_SERVICE_ROLE_KEY` permanece solo en el entorno de servidor.
- `supabase-config.js` contiene únicamente la URL pública y la clave publicable del proyecto oficial.
- Nunca subir tokens, contraseñas, claves secretas ni credenciales de pago al repositorio o al navegador.
