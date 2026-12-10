# ÍMPETU US — Auditoría y cola de trabajo
Fecha: 2026-12-10
Rama: audit/impetu-polish-2026-12-10
Base: 24a5835f666059fc278bfad0256130f0e4d2cc10

## Estado confirmado
- Supabase `impetu-us`: ACTIVE_HEALTHY, PostgreSQL 17.
- Edge Functions activas: `game-api` v8 y `telegram-register` v4.
- El registro de Telegram ya devuelve el ID y el código de perfil lo pinta en `#telegramId`; verificar el flujo visual completo en Telegram al desplegar.
- El bono de bienvenida está configurado en el registro para 500 US solo a jugadores nuevos.
- El menú inferior no muestra Misiones. La vista y el código de misiones siguen en el HTML/JS como módulos internos; no se borran durante esta pasada para no romper recompensas o dependencias.
- El acceso rápido de Recompensas fue retirado de Inicio; su centro interno sigue en el código.
- Se conserva el Mercado aprobado y sus sistemas de vitrina, cofres, colecciones, estilos, evolución y comunidad. No añadir sala de subastas.
- Patrocinios quedan ocultos y reservados para una fase futura.
- Regla de retiro acordada en interfaz: mínimo 10 USDT brutos, 20% mantenimiento, +1 USDT de desbloqueo transferido por separado. No implica pagos reales activos.

## Hallazgos de observabilidad (últimas 24 h)
- Logs de Edge Functions: game-api 247 respuestas 200 (promedio 281 ms, máximo 2.876 ms); telegram-register 68 respuestas 200 (promedio 607 ms, máximo 2.891 ms).
- También aparecen game-api: 7 respuestas 409, 4 respuestas 500 y 2 respuestas 400; telegram-register: 4 respuestas 400. Los cuatro 500 quedaron correlacionados con errores SQL `permission denied` al leer `wallets`, `game_states` y `ledger_entries` desde el rol servidor. Los 409 revisados el 10-12-2026 a las 11:15 y 11:54 UTC corresponden a `Saldo insuficiente` en `impetu_game_action`, por lo que son rechazos esperados de economía y no fallos de disponibilidad.
- **Corrección aplicada en Supabase:** se concedió `SELECT` únicamente a `service_role` sobre `wallets`, `game_states` y `ledger_entries`. La consulta de verificación confirmó los tres permisos. No se concedió acceso a `anon` ni `authenticated`. La migración quedó registrada como `20261210124745` (`grant_service_role_profile_read_access`).
- **Corrección aplicada a registro Telegram:** los 400 de `telegram-register` del 10-12-2026 a las 02:37–02:39 UTC fueron causados por `column reference "player_id" is ambiguous` en `register_telegram_player` (línea 30). Se aplicó `#variable_conflict use_column`, conservando la firma de respuesta y la lógica de bono único de 500 US. Se verificó en `pg_proc` que el guard está instalado y que la función conserva `SECURITY DEFINER` y el tipo de respuesta esperado. La migración queda documentada en `20261210130000_fix_telegram_registration_player_id_ambiguity.sql`. Falta validar un nuevo registro real desde Telegram después del despliegue/prueba de usuario.
- Los dos game-api 400 del 10-12-2026 a las 03:01 UTC se identificaron como reglas de negocio esperadas: `Ya tienes una jornada activa` y `La jornada no cumple el tiempo mínimo o ha expirado`. Se ajustó `game-api` para responder 409 ante estos conflictos y otros rechazos esperados de estado (sesión inválida, negocio ya adquirido/mejora no disponible, misión/evento/colección no listos, cofre/estilo/evolución sin requisitos), manteniendo 400 para payloads inválidos y errores de solicitud. Cambio guardado en la rama; pendiente de despliegue y verificación.
- Advisors: no se reportan incidencias críticas/advertencias de rendimiento o salud; aparece una advertencia de seguridad de Auth sobre protección contra contraseñas filtradas desactivada (relevancia baja mientras el acceso sea Telegram OTP).
- Supabase reporta 26 tablas con RLS activo y sin políticas. Verificación de permisos SQL: no hay privilegios directos de tablas públicas concedidos a anon/authenticated; la API del juego usa Edge Functions y rol servidor. Mantener este diseño y revisar funciones SECURITY DEFINER/grants como defensa adicional.
- Se reportan 23 índices sin uso todavía; no eliminarlos solo por esta señal, porque puede ser una base con poco tráfico y algunos índices son preventivos.

- **Verificación posterior al arreglo de permisos:** en los 10 minutos posteriores, los logs mostraron 12 respuestas 200 de game-api (promedio 234 ms, máximo 337 ms) y 4 respuestas 200 de telegram-register; sin 4xx/5xx en esa ventana.
- **Observabilidad más reciente (12:00–12:44 UTC):** 114 llamadas de Edge Functions, todas 200: `game-api` 90 llamadas (promedio 273 ms, máximo 1.072 ms) y `telegram-register` 24 llamadas (promedio 454 ms, máximo 1.165 ms). No hubo 400, 409 ni 500 en esa ventana.
- **Seguridad de funciones privilegiadas:** se verificó que las funciones `SECURITY DEFINER` de `public` (`impetu_game_action`, `impetu_profile_summary`, `impetu_social_action` y `register_telegram_player`) no son ejecutables por `anon` ni `authenticated`; `service_role` conserva los permisos esperados.
- **Optimización de perfil:** el evento inicial de cuenta cargaba el estado del jugador y luego `refreshProfile()` volvía a solicitarlo inmediatamente. Se eliminó esa llamada duplicada reutilizando el estado inicial y se aplazó la consulta pesada de estadísticas hasta que el jugador abra Perfil. Comunidad también carga su panel y ranking solo cuando se abre esa sección (o si ya estaba abierta al autenticar). Esto reduce llamadas de inicio sin afectar las operaciones del juego. Cambios en `app.js`, pendientes de despliegue/prueba.
- **Recuperación de acceso:** si falla la verificación de Telegram por un error temporal, tocar Perfil vuelve a intentar el registro sin lanzar solicitudes simultáneas; si `initData` expiró, el mensaje indica reabrir el juego. Se actualizó el parámetro de caché de `app.js` y `telegram-auth.js` en `index.html` para que el navegador no conserve los scripts anteriores.
- **Integridad de jornadas:** se detectó que el cliente modificaba XP/racha antes de confirmar `work_complete`; si el servidor rechazaba el cobro, la interfaz podía mostrar progreso local no confirmado y dejar una sesión activa. Se cambió para actualizar la racha solo después del éxito, usar el XP devuelto por el servidor y solicitar `work_cancel` cuando falla la acreditación. El timeout también espera la cancelación antes de continuar. El mensaje de error distingue si el servidor confirmó el cierre o si la sesión se liberará automáticamente. Cambio guardado en `app.js`, pendiente de pruebas en Telegram.
- **Estado Vercel:** producción `READY` en commit `b1769e7` (reglas de retiro restauradas y Patrocinios ocultos). Existe un preview `READY` en la rama de auditoría, pero corresponde al commit inicial `3fdae5b`, anterior a los últimos cambios de `app.js` y `game-api`; no se considera una validación de la versión actual. No se ha desplegado a producción.

## Cola priorizada antes de producción
1. **Errores restantes:** corregidas las 3 respuestas 400 de telegram-register causadas por la ambigüedad de `player_id`; queda una respuesta 400 anterior por `permission denied for table players`, cuya llamada no coincide con el código actual y debe vigilarse para confirmar si fue un cliente/caché antiguo. Los 409 inspeccionados son rechazos esperados por saldo insuficiente. Verificar tras despliegue la nueva clasificación 409 de jornada activa/tiempo mínimo.
2. **Perfil e identidad:** probar inicio desde Telegram, ID, nombre, foto, saldo, estadísticas, refresco manual y retorno al perfil. Confirmar que el perfil no hace llamadas duplicadas ni queda bloqueado por estados de carga.
3. **Rendimiento móvil:** perfilar Inicio, Perfil, Mercado y Comunidad en móvil; revisar renderizados completos, listeners repetidos, consultas innecesarias y carga inicial. No reducir controles de seguridad ni persistencia de saldo.
4. **Mercado:** probar compra, cofre, colección, personalización, evolución y mercado entre jugadores; verificar saldo/inventario en servidor e idempotencia ante doble toque o reintento.
5. **Economía y negocios:** probar trabajo, energía, negocios, ingresos, XP, recompensas y persistencia entre sesiones; confirmar que no se dupliquen créditos.
6. **Navegación y limpieza:** asegurar que Misiones no aparezca como pestaña ni acceso de inicio; mantener las mecánicas subyacentes que dependan de ellas hasta revisar dependencias. Recompensas sin acceso rápido en Inicio. Patrocinios ocultos. Sin sala de subastas.
7. **Seguridad:** revisar grants y funciones SECURITY DEFINER, rate limits y validación de payloads; no exponer secretos en frontend. Mantener la clave publicable únicamente en navegador.
8. **Retiro informativo:** verificar que el texto muestre 10 USDT brutos + 20% mantenimiento + 1 USDT aparte; no activar pagos ni publicar direcciones de cobro sin tesorería y verificación reales.
9. **Pruebas finales:** comprobar sintaxis, rutas, navegación, accesibilidad móvil y flujo de Telegram; consolidar en una única versión lista para despliegue.

## Restricciones de producto
- Conservar lo ya aprobado; cambios pequeños y reversibles.
- No enviar imágenes por el chat.
- No activar pagos reales, retiros ni compras externas sin integración y verificación completas.
- No crear sala de subastas.
- No reintroducir la pestaña Misiones ni el acceso rápido de Recompensas en Inicio.
- Mantener Patrocinios ocultos, conservando su base para futuro.
