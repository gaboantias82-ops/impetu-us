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


---

## CHECKPOINT MAESTRO — ÍMPETU US
Última actualización: 2026-12-10
Número de sincronización: **IMPETU-001**
Rama de trabajo auditada: `audit/impetu-polish-2026-12-10`
Commit de referencia al crear este checkpoint: `24a5835f666059fc278bfad0256130f0e4d2cc10`
Estado: **PRELANZAMIENTO — NO PUBLICAR A PRODUCCIÓN TODAVÍA**

### Acuerdos funcionales que deben conservarse
- Trabajos/jornadas sin límite diario. La economía del juego usa US virtual; no confundirlo con USDT real.
- Premios canjeables únicamente en misiones o torneos financiados. No prometer conversión ni ganancias garantizadas por jugar.
- Bono de bienvenida: 500 US, solo una vez para jugadores nuevos.
- Membresías mensuales, sin prueba gratuita y compradas desde la web: Bronce USD 4.99, Oro USD 9.99, Élite USD 19.99. La tienda de membresías se ubica dentro de Perfil. VIP no multiplica el saldo retirable ni garantiza USDT.
- Mercado: conservar lo existente e incorporar vitrina exclusiva, cofres con probabilidades visibles, colecciones, personalización, artículo legendario semanal y ranking. **No crear sala de subastas.**
- Navegación: Misiones fuera del menú/pestañas; no borrar su lógica interna mientras haya dependencias. Recompensas fuera del acceso rápido de Inicio.
- Patrocinios ocultos por ahora, conservando la base para una fase futura.
- Telegram/Make: mantener automatizaciones existentes; respuestas automáticas de Ímpetu AI; notificaciones de novedades de usuarios al chat privado del propietario; excluir avisos por cada misión completada. Evitar que /start duplique registros, bonos o mensajes; conservar filtros y rutas que ya fueron probados.
- Perfil: nombre, foto, ID Telegram, saldo y estadísticas; reintento controlado de autenticación; no duplicar llamadas al cargar. Comunidad/ranking se carga al abrir su sección.
- Sesiones de trabajo: no actualizar XP/racha antes de que el servidor confirme la acreditación; si falla, cancelar/liberar sesión y conservar progreso confirmado.
- Seguridad: saldo y recompensas autoritativos en servidor; idempotencia ante dobles toques/reintentos; no exponer service-role ni secretos en frontend.

### Regla de retiro vigente (sustituye versiones anteriores)
- Mínimo: 10 USDT brutos disponibles.
- Mantenimiento: 20% del bruto.
- 1 USDT adicional de desbloqueo, transferido por separado; no se descuenta de los 10 USDT.
- Ejemplo vigente: retiro bruto de 10 USDT = 2 USDT mantenimiento y 8 USDT netos; aparte, 1 USDT de desbloqueo.
- La interfaz es informativa: no habilitar solicitudes ni pagos hasta integrar tesorería, validación de saldo/destino/red, TXID y auditoría. Las referencias antiguas al 10% o a recibir 7 USDT quedan reemplazadas por esta regla posterior.

### Depósitos USDT y tesorería
- Direcciones proporcionadas para recepción: TRC20 `TZGJUEXHZigQFrsagcELoaTr9U5bkCkxtr`; BEP20 `0xe3ec3689fb8056fae53894efee1611db63c0548e`.
- No aceptar depósitos reales hasta confirmar ambas direcciones y contratos/token correctos en BingX, desplegar verificador blockchain real, migración revisada, función segura, rol de administrador y panel privado.
- No acreditar con banderas booleanas manuales ni mezclar USDT real con saldo virtual del juego.

### Registro de correcciones / numeración
- Cada nueva corrección terminada recibe el siguiente número consecutivo: IMPETU-002, IMPETU-003, etc.
- Cada checkpoint debe anotar: número, fecha, rama, commit SHA, corrección realizada, archivos/migraciones afectados, pruebas ejecutadas y resultado, despliegue (si existe) y pendientes/bloqueos.
- No aumentar el número por ideas o tareas pendientes; solo al cerrar una tanda de correcciones comprobada.
- Al comenzar un chat nuevo, el asistente debe buscar este archivo y decir primero el último número y commit encontrados. El usuario confirma que coincide antes de continuar. Si no puede acceder al repositorio, debe pedir el número que el usuario tiene, no adivinarlo.
- Nunca declarar "solucionado" o "listo para producción" sin pruebas documentadas. Separar claramente: implementado en código, aplicado en base de datos, desplegado en preview y desplegado en producción.

### Estado del checkpoint IMPETU-001
- La rama de auditoría incluye 38 commits por delante de main en la comparación realizada.
- Correcciones de permisos SQL y ambigüedad del registro Telegram constan en la auditoría como aplicadas y verificadas.
- Cambios de clasificación de errores, optimización del perfil y corrección de sesiones de trabajo están en la rama y requieren validación en el despliegue más reciente.
- Existe código de depósitos en una rama separada de prelaunch; no está integrado ni activado en producción.
- No hay administradores registrados en `admin_users`, no existe `treasury_config` y no está desplegada la Edge Function `deposit-api`.
- No considerar el preview anterior como versión final: el último despliegue de auditoría encontrado corresponde al commit `0fe12092f6d194de9078fcf0a4540c816adaa7fe`, no al commit de referencia de este checkpoint.
- Siguiente paso: consolidar las ramas/features aprobadas sin sobrescribir la auditoría, desplegar un preview del commit consolidado y ejecutar pruebas funcionales completas antes de producción.


## Trabajo en curso — tesorería y conversión (2026-12-10)
- Se corrigió en `index.html` la regla informativa de retiro: desbloqueo separado equivalente al 10% del importe bruto solicitado; mantenimiento del 20% sigue aplicado al bruto. Ejemplos: 10 USDT → 1 USDT aparte; 100 USDT → 10 USDT aparte.
- Se reemplazaron los mensajes absolutos que describían US como puntos sin valor retirable por un texto condicionado: el saldo US podrá ser elegible para conversión a USDT cuando el sistema esté habilitado y se cumplan sus reglas. Esto no activa conversión ni promete pago automático.
- Esta corrección está guardada en la rama de auditoría, commit `a4f3953d62318ffe659610aea871d01e2cad8d10`. No se ha validado todavía en preview.
- **Blockchain y panel privado siguen pendientes de implementación y pruebas.** La rama `feat/usdt-deposits-prelaunch` contiene una base de intake y migración, pero el endpoint todavía acepta verificaciones manuales booleanas y no consulta TRON/BSC; no debe acreditar fondos. En Supabase siguen sin existir `treasury_config` ni `admin_users` poblado, y no está desplegada `deposit-api`.
- Para completar el verificador: validar TX en exploradores/RPC de cada red, chain/token contract exacto, dirección receptora, evento Transfer, importe y decimales por red, éxito/finalidad, confirmaciones, duplicados e idempotencia; mantener el crédito automático apagado hasta pruebas.
- Referencias de contratos a validar antes de fijarlos: TRON USDT TRC20 y BNB Smart Chain BEP20. BingX admite BEP20 según su documentación, pero el contrato/token que efectivamente se envía debe confirmarse para evitar acreditar tokens homónimos o incompatibles. La dirección receptora BEP20 del proyecto no es el contrato del token.
- No incrementar el checkpoint a IMPETU-002 hasta completar y probar el verificador, el panel y las correcciones de interfaz en preview. No activar depósitos ni pagos reales.


## Trabajo en curso — implementación blockchain y panel (2026-12-10)
- Rama de trabajo aislada inicial: `feat/impetu-blockchain-treasury-2026-12-10`; integración limpia actual: `feat/impetu-treasury-integrated-2026-12-10`, creada desde el checkpoint IMPETU-001; no desplegar ni fusionar todavía.
- Confirmación del propietario: BingX permite enviar USDT por BNB Smart Chain (BEP20). El contrato que se valida en BSC se fija como Binance-Peg USDT/BSC-USD `0x55d398326f99059fF775485246999027B3197955`; confirmar nuevamente contra la transacción real de prueba antes de activar.
- Implementado en código: verificador de solo lectura TRON TRC20 y BNB Smart Chain BEP20; comprueba TXID, éxito, contrato, evento Transfer, destinatario, importe, confirmaciones y bloque canónico BSC. TRON consulta transacción solidificada y eventos por TXID.
- Implementado en código: Edge Function `deposit-api` con acciones de jugador y acciones administrativas; la aprobación ignora flags del navegador y vuelve a verificar en servidor antes de llamar al RPC de contabilidad.
- Implementado en código: migraciones 007/008 para tesorería desactivada y RPC de aprobación que exige evidencia blockchain, conserva evidencia en ledger/auditoría y mantiene separados US virtual y USDT.
- Implementado en código: panel privado `admin/treasury.html` y `admin/treasury.js`, con login Supabase, control de rol en servidor, resumen, cola, verificación, aprobación y rechazo.
- Secretos pendientes para despliegue: `TRONGRID_API_KEY` y `BSC_RPC_URL`; no se han creado ni solicitado aún. No hacen falta claves privadas ni fondos reales para desarrollo.
- Pendiente de validar: ejecutar pruebas Deno/TypeScript y pruebas de integración contra TXIDs históricos públicos en ambas redes; revisar la compatibilidad exacta de esquema/migraciones contra la base oficial; confirmar contrato BSC con TXID real de BingX; registrar el UUID Auth real del administrador al preparar despliegue.
- Estado de infraestructura: migraciones no aplicadas, función no desplegada, admin_users no poblado, panel no publicado, intake=false y auto_credit=false. No se han movido fondos.
- Checkpoint sigue siendo IMPETU-001 hasta completar validaciones. No declarar IMPETU-002 aún.


### Ampliación del panel (mismo trabajo en curso)
- Se añadió supervisión de retiros abiertos desde `cash_payout_requests` en modo solo lectura; no se aprobó ni pagó ningún retiro.
- El resumen administrativo ahora muestra estado de recepción, auto-crédito, direcciones TRC20/BEP20 y umbrales de confirmación. Las opciones no se pueden activar desde el navegador.
- Se fijó la comparación de direcciones TRON como Base58 sensible a mayúsculas/minúsculas; el verificador normaliza también formatos hexadecimales de eventos.
- BNB Smart Chain requiere ahora que el recibo pertenezca al bloque canónico y que el bloque figure como `finalized`, además de las confirmaciones mínimas.
- Se añadió prueba de integración simulada para TRON y BSC que no envía fondos ni consulta la red. El archivo está creado, pero no se ejecutó porque el entorno de trabajo no tiene Deno instalado; la prueba queda pendiente de correr con `deno test --allow-env supabase/functions/deposit-api/blockchain_test.ts`.
- Se consultó el esquema remoto sin modificarlo: existen `cash_payout_requests`, `cash_wallets`, `cash_ledger_entries`, `deposit_requests`, `admin_users` y `admin_audit_logs`; `treasury_config` aún no existe. Se ajustó el RPC para que el identificador de auditoría use UUID.
- Último commit de implementación antes de esta anotación: `80815906c2cf5be434cc33daad7e9b2a0bede0ff`. Todo permanece en la rama de feature; no hay migraciones aplicadas, función desplegada ni fondos movidos.


### Revisión técnica adicional
- Último commit funcional revisado: `bde2daa46071c076869bfaaeee82c830337dd040`.
- Se corrigió el formato del TXID BSC sin prefijo `0x` almacenado en la tabla y se normaliza solo al llamar JSON-RPC.
- El verificador BEP20 consulta en cadena `symbol()` y `decimals()` del contrato fijado, exige USDT/18, chain ID 56, recibo exitoso, evento Transfer al destino exacto, bloque canónico y etiqueta `finalized`.
- El verificador TRC20 consulta el nodo solidificado, verifica éxito y confirmaciones, y obtiene eventos por TXID confirmado; normaliza direcciones Base58/hex para comparar destinatario y contrato.
- Se verificó sintaxis del JavaScript del panel con Node `--check`. No se ejecutó la prueba Deno ni la función Edge en Supabase; siguen pendientes por falta de Deno, secrets y despliegue.


### Revisión y endurecimiento adicional — 2026-12-10
- Se actualizó la copia de `index.html` de la rama de tesorería con el texto vigente de conversión/retiros desde auditoría; se corrigieron etiquetas que llamaban al saldo US "saldo real de tu billetera" y textos que lo describían como puntos sin conversión posible. Ahora se distingue el saldo US del juego del saldo USDT y se condiciona la conversión a elegibilidad, reglas y habilitación.
- El retiro informativo conserva el mínimo de 10 USDT brutos, mantenimiento del 20% y desbloqueo separado del 10% del bruto (no se resta del retiro).
- Se endureció el verificador BEP20: además del TXID solicitado, exige coincidencia del hash devuelto por `eth_getTransactionByHash` y del `transactionHash` del recibo. Se ajustó el fixture de prueba.
- Se añadió GitHub Actions para ejecutar `deno check` y las pruebas simuladas de TRON/BSC en cada push de esta rama y en PR hacia la rama audit. La primera ejecución está en curso; todavía no se declara prueba aprobada.
- Auditoría remota Supabase: existen las tablas base requeridas, no existe aún `treasury_config`, `admin_users` tiene 0 registros y la función `deposit-api` no está desplegada. No se aplicaron migraciones ni se alteró la base.
- El análisis de esquema confirmó compatibilidad inicial de columnas y constraints de `deposit_requests`, `cash_wallets`, `cash_ledger_entries` y `admin_audit_logs`; falta aplicar las migraciones en un entorno de staging y ejecutar pruebas de RPC/función contra ese esquema.
- El panel conserva pagos de retiros deshabilitados (solo lectura). No se han configurado secretos, registrado administrador, activado intake/auto-crédito ni movido fondos.
- Commit de endurecimiento BSC: `34ae434a3eecebdfd3492d6eda2d322d1220f3ff`; fixture: `219d5d8a65a0e976d686c32baf1c92e2acbf88a6`; workflow CI: `4abe0f3cf9f7521238adf277194e8edde0434f60`.


### Hallazgos adicionales de interfaz y manejo de errores — 2026-12-10
- Se detectaron cuatro textos dinámicos en `app.js` que todavía decían que las recompensas US "no son dinero real ni retirables". Se actualizaron para explicar que el saldo elegible podrá convertirse a USDT cuando se habilite la conversión y se cumplan las reglas. También se corrigió el pie de la recompensa de colección.
- Se cambió el manejo de excepciones inesperadas de `deposit-api`: ahora registra el error en logs del servidor y responde con mensaje genérico HTTP 500, sin filtrar mensajes internos al cliente.
- Se verificó en la base oficial que las tablas de jugadores, billeteras, depósitos, retiros y auditoría tienen las columnas y relaciones consultadas por el panel; todas las tablas financieras revisadas tienen RLS activo. La función `impetu_review_deposit` aún no existe, como se espera antes de aplicar la migración 008.
- El primer CI detectó errores TypeScript y falló. Tras las correcciones, una ejecución posterior de GitHub Actions quedó **SUCCESS**: `deno check` y pruebas simuladas TRC20/BEP20 pasaron en el commit `cd50526f9f0d7c3b2389594015b0299057e7eed8`. Después se añadieron un caso negativo para TXID BSC discordante y verificaciones de sintaxis JavaScript; la ejecución final posterior sí quedó en SUCCESS en el commit `9e099c51e280e4a41aa5dd3d76e286b520c729fd`, incluyendo ambos cambios.
- No se ha aplicado ninguna migración, desplegado `deposit-api`, creado un administrador, configurado secretos ni habilitado depósitos. La creación de un branch Supabase de staging requiere aprobación explícita del costo de USD 0.01344 por hora.
- Vercel rechazó un nuevo preview por límite de API/despliegues gratuitos alcanzado (código 402; reintentar tras 24 horas). No se modificaron límites, plan ni controles del equipo.


### Consolidación para revisión — 2026-12-11
- Rama de integración limpia: `feat/impetu-treasury-integrated-2026-12-10`, creada directamente desde el último checkpoint de auditoría `82fb89446f4510801c4d5203b5c6f83776d87355`; comparación final con audit: 13 commits ahead, 0 behind.
- Incluye los cambios revisados de tesorería, panel, migraciones, copy de conversión en `index.html` y mensajes dinámicos de recompensa en `app.js`.
- PR de revisión: #5, abierto como borrador; PR #4 quedó cerrado por estar basado en una rama divergente. No hay merge.
- CI de la rama limpia: **SUCCESS** en el commit `9e099c51e280e4a41aa5dd3d76e286b520c729fd`: chequeo de sintaxis de `app.js` y `admin/treasury.js`, `deno check` de la Edge Function y tests simulados TRC20/BEP20 (incluido rechazo de TXID BSC discordante).
- Checkpoint maestro sigue **IMPETU-001**. No marcar IMPETU-002 hasta completar staging, pruebas de integración y preview.


### Dependencias y cierre de revisión de código — 2026-12-11
- Se fijó `@supabase/supabase-js` a la versión exacta `2.120.0` tanto en la Edge Function como en el panel privado, evitando resolver automáticamente cualquier versión futura de la rama 2.x.
- Esta fijación no cambia la arquitectura ni activa operaciones reales. La ejecución CI final deberá confirmar que la versión exacta resuelve y compila.
