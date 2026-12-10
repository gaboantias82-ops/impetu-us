# ÍMPETU US — entorno independiente de pruebas

## Recursos

- Proyecto Supabase: `impetu-us-pruebas`
- Project ref: `sfnpgxbqhqjhoukwzdjb`
- Región: `us-east-1`
- Rama Git de pruebas: `staging/impetu-social-systems`
- Proyecto Vercel: `impetu-us-game` (preview aislada por la configuración estática de esta rama)

La rama de pruebas usa `supabase-config.js` apuntando únicamente al proyecto de pruebas. No cambies ese archivo por la configuración de producción.

## Secreto pendiente para iniciar sesión desde Telegram

La Edge Function `telegram-register` necesita el secreto `TELEGRAM_BOT_TOKEN` en el proyecto de pruebas. Debe configurarse desde el panel de Supabase, en los secretos de Edge Functions.

No pegues el token en GitHub, Vercel, este archivo ni el código del navegador. Supabase proporciona las variables del proyecto y la clave de servicio al runtime de Edge Functions; nunca las publiques ni las copies al frontend.

Hasta que ese secreto exista, la interfaz del preview puede abrirse, pero el registro/autenticación de Telegram no completará el inicio de sesión.

## Migraciones

Orden previsto en un proyecto nuevo:

1. `20261209000100_initial_schema.sql` — base compatible con el modelo de jugadores y billeteras del juego.
2. `20261209000200_compat_existing_schema.sql` — tablas de juego, misiones, auditoría y campañas.
3. `20261209000300_telegram_registration.sql` — registro seguro y bono único de 500 US solo para cuentas nuevas.
4. `20261210000100_sponsor_monetization_foundation.sql` — estructura de patrocinadores y libro separado de USD/USDT/USDC, sin activar pagos.
5. `20261210000200_social_multiplayer_systems.sql` — referidos, alianzas, clasificación y mercado.
6. `20261210000300_game_action_rpc.sql` — acciones principales del juego en servidor.
7. `20261210000400_query_indexes_security.sql` — índices y permisos de RPC.

Las funciones Edge `game-api` y `telegram-register` están desplegadas en el proyecto de pruebas. `game-api` enruta las acciones sociales y las acciones principales al RPC correspondiente.

## Pruebas ejecutadas

- Panel social y generación de código de referido.
- Vinculación de referido y calificación solo después de actividad recompensada; un depósito no califica el referido.
- Creación, unión y cierre de alianza.
- Publicación, compra y cancelación de artículos; la cancelación devuelve el artículo al inventario.
- Comisión de mercado del 5% redondeada hacia abajo en unidades US enteras.
- Clasificación global.
- RPC principal `impetu_game_action` y consulta de estado.
- Los registros de jugadores de prueba se eliminaron al terminar las pruebas.

## Protección de producción

No se importaron jugadores ni saldos de producción. No se aplicaron estas migraciones al proyecto de producción. No promociones el preview ni fusiones migraciones a producción hasta revisar y aprobar explícitamente el cambio.
