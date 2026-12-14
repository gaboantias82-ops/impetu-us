# ÍMPETU US · IMPETU-019
## Centro de comunicaciones y auditoría de Telegram

### Alcance
- Página administrativa aislada en `/admin/communications.html`.
- Inicio de sesión Supabase y comprobación del rol activo en `admin_users` desde Edge Function.
- Borradores y registro de auditoría en `public.telegram_publication_log`.
- Publicación manual en los tres canales oficiales.
- Protección idempotente y bloqueo de reenvío cuando Telegram devuelve un resultado incierto.
- Los pagos comprobados requieren confirmación explícita, importe, fecha, red y TXID hexadecimal de 64 caracteres.
- La Mini App incorpora enlaces a Pagos comprobados, Comunidad y Noticias.
- No se automatizan transferencias ni se marca un pago como realizado por sí solo.

### Requisitos pendientes antes de activar
1. La migración ya está aplicada únicamente al proyecto de pruebas.
2. Mantener `TELEGRAM_PUBLISHING_ENABLED` sin el valor de autorización exacto; la función queda bloqueada por defecto.
3. Configurar `TELEGRAM_BOT_TOKEN` como secreto de Edge Functions en pruebas cuando llegue el momento de habilitar publicaciones.
4. Confirmar que el bot conserva permiso de publicación en los tres canales.
5. Configurar `TELEGRAM_PUBLISHING_ENABLED=I_AUTHORIZE_IMPETU_TELEGRAM_PUBLISHING` solo después de una prueba administrativa y autorización expresa.
6. Probar primero un anuncio inocuo en el canal de Noticias y revisar el registro.
7. Verificar el flujo de comprobantes con datos de prueba que no representen pagos reales.

### Seguridad
- La clave del bot y la clave service-role no llegan al navegador.
- El navegador solo envía solicitudes a la Edge Function.
- La Edge Function valida JWT, consulta `admin_users` y exige rol activo; `finance` solo puede preparar comprobantes de pago, mientras que noticias y comunidad quedan restringidas a `admin` y `super_admin`.
- La tabla tiene RLS habilitado y no concede acceso a `anon` ni `authenticated`.
- Si el envío queda en estado incierto, se bloquea el reenvío automático para evitar duplicados.

### Estado
- Preparado en rama: `feature/impetu-019-comms-admin`.
- No fusionado.
- Migración aplicada únicamente al proyecto Supabase de pruebas.
- Edge Function `telegram-publisher` activa en pruebas, versión 3, con verificación JWT obligatoria.
- La publicación exige el interruptor secreto del servidor; no se ha configurado en este trabajo.
- No se ha enviado ningún mensaje a Telegram.
- No se ha movido ningún fondo.

### Nota de compatibilidad
Esta rama parte de `feat/treasury-payout-lifecycle` para evitar heredar el splash IMPETU-017 rechazado. No se debe fusionar sobre la rama de laboratorio que contiene ese splash sin corregir primero su base.
