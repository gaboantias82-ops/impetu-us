# Checkpoint 0434 — Publicación de página de alianzas

Fecha: 2026-12-23

## Alcance
- Publicar únicamente la página estática `/alianzas.html` para presentar ÍMPETU US a jugadores y posibles socios.
- La página informa mecánicas generales, condiciones relevantes de US/USDT, ausencia de garantías y canales de contacto oficiales.
- No se agregan cifras de audiencia, ingresos, conversiones ni promesas de resultados.

## Seguridad y límites
- No se modifica la aplicación de juego ni su navegación.
- No se modifica economía, balances, depósitos, retiros, contratos, Supabase, Edge Functions, RLS, secretos ni tesorería.
- No se integra publicidad, SDK, offerwall, iframe ni postback.
- No se envían solicitudes a patrocinadores ni se aceptan términos comerciales.

## Verificación prevista
- Revisar que `/alianzas.html` responda HTTP 200 en producción.
- Confirmar que el botón de contacto apunta al bot oficial `@IMPETUDBOT`.
- Mantener la página separada de la navegación principal hasta una autorización posterior.
