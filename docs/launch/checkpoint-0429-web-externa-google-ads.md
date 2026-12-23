# ÍMPETU US — Checkpoint 0429: modalidad web externa y monetización Google

**Fecha:** 2026-12-22  
**Rama:** `feature/impetu-0429-web-external-ads`  
**Baseline exacto:** producción 0425 / SHA `659d65c24509ecce5483b183c31c47eb5673fac6`  
**Deployment protegido:** `dpl_PhvSb2vNZpzivDpZToDpDLuiTdYd` (READY, producción).  
**Estado:** planificación técnica confirmada y rama aislada creada. No hay cambios en código de aplicación, Supabase, Make, tesorería ni producción. No hay anuncios Google activos ni cuenta publicitaria aprobada verificada.

## 1. Decisión del producto

- Telegram Mini App sigue siendo la experiencia principal.
- Se prepara una modalidad web externa complementaria, con las mismas secciones y el mismo estado de jugador: Inicio, Mercado, Trabajo, Imperio y Retiros.
- Una sola aplicación y una sola cuenta/progreso. No crear una economía paralela ni duplicar saldos.
- Los anuncios Google serán inventario publicitario normal: sin recompensas por impresión, visualización o clic.
- No mostrar anuncios durante partidas, retos, minijuegos ni acciones de energía. Solo en superficies de navegación/descanso aprobadas.
- En Telegram, mantener Google Ads/AdSense/Ad Manager desactivados hasta demostrar una integración expresamente admitida por Google para el WebView de Telegram.
- En navegador externo, estudiar Google Ad Manager como capa de gestión/serving y AdSense como fuente de demanda conectada, no como dos implementaciones de etiquetas independientes.

## 2. Hallazgo crítico de autenticación

El frontend actual (`telegram-auth.js`) sale inmediatamente si no existe `Telegram.WebApp.initData`; por tanto, el juego no admite hoy una sesión externa.

La Edge Function `telegram-register` valida la firma de `initData`, registra/vincula el jugador y emite un magic link de Supabase Auth. La Edge Function `game-api` valida la sesión Supabase y resuelve el jugador por `auth_user_id`. Esto confirma que la vía externa debe validar identidad en servidor y emitir una sesión de Supabase vinculada al mismo jugador.

**Diseño recomendado para la modalidad web:**
1. Usar el flujo oficial actual Telegram Login / OpenID Connect para el navegador externo; no confiar en IDs enviados libremente por el cliente.
2. Registrar en BotFather las URLs permitidas del sitio y del callback OIDC antes de habilitar el inicio de sesión.
3. Crear un endpoint servidor/Edge Function dedicado que valide la respuesta OIDC (firma, emisor/audiencia, nonce/estado y expiración), aplique rate limit y localice la cuenta existente por `telegram_id`. Si se opta por el widget legado, validar su HMAC y `auth_date` según su especificación, sin mezclar ambos protocolos.
4. Reutilizar el `auth_user_id` existente y emitir un token de acceso de un solo uso para completar Supabase Auth. No crear otra cuenta/jugador ni acreditar los 500 US otra vez.
5. El cliente externo usa la sesión Supabase existente y las mismas APIs autorizadas. No exponer service role ni bot token.
6. Rechazar identidad incompleta, firmas incorrectas, replay/fechas vencidas y cuentas inactivas; añadir controles de CSRF/origen, no-store y límites de intentos.

**No hacer:** aceptar `telegram_id`, `player_id`, balance o permisos enviados por el navegador como prueba de identidad; almacenar tokens de sesión en URLs persistentes; usar credenciales administrativas en frontend.

## 3. Plan de anuncios y ubicaciones

- Preparar componentes/slots vacíos y responsivos, sin cargar etiquetas de Google hasta que exista aprobación y configuración real.
- Ubicaciones candidatas: un slot discreto en Inicio después del bloque principal; uno entre módulos de Mercado (nunca dentro de la compra/venta); uno al final de vistas informativas de Imperio; y uno en pantallas de navegación no interactiva.
- No insertar anuncios en Trabajo, dentro de minijuegos, durante temporizadores, al completar retos, junto a botones de retiro/depósito, ni cerca de controles que puedan provocar clics accidentales.
- No interstitials, pop-ups, auto-refresh agresivo, anuncios incentivados, ni mensajes que pidan hacer clic.
- Mantener una sola carga publicitaria por vista/slot visible, con lazy loading y reserva de espacio para evitar saltos de layout.
- Añadir consentimiento/privacidad y controles regionales antes de cualquier solicitud publicitaria cuando corresponda.
- Medir impresiones/solicitudes y errores sin registrar información personal innecesaria.

## 4. Condiciones Google antes de monetizar

- Registrar un dominio propio para ÍMPETU y conectarlo a Vercel. El dominio actual `impetu-us-game.vercel.app` sirve para previews, pero no debe darse por elegible como sitio AdSense: Google pide un dominio estándar propio y solo permite subdominios en casos de host partners específicos.
- Verificar titularidad del dominio propio y añadirlo al producto/editorial correspondiente.
- Solicitar y obtener aprobación de AdSense/Ad Manager según el flujo aplicable; aprobación no se presume.
- Validar las políticas de Google para contenido relacionado con juego, activos convertibles, premios y retiros. El diseño económico actual (US convertible a USDT y retiros) puede activar restricciones de publisher o revisión adicional; no clasificarlo automáticamente como gambling ni prometer elegibilidad.
- Confirmar consentimiento de usuarios, privacidad, cookies/identificadores, transferencias y divulgaciones del operador.
- Solo después de aprobación, añadir IDs reales de publisher, network/ad unit y etiquetas oficiales; nunca usar IDs inventados ni etiquetas de producción sin revisión.

## 5. Compatibilidad Telegram vs web

- Telegram controla su propio WebView; el desarrollador de la Mini App no puede registrar por su cuenta el SDK nativo de Google Mobile Ads dentro del contenedor de Telegram.
- No activar etiquetas web de Google en Telegram hasta confirmar que la integración concreta está permitida y soportada por Google.
- La web externa es el destino preferente para la prueba de monetización web, sujeto a aprobación del sitio y políticas.
- La Mini App seguirá abriendo normalmente y puede ofrecer un enlace voluntario a la versión web para funciones compatibles; no forzar redirecciones ni romper el flujo actual.

## 6. Secuencia de implementación

1. Implementar autenticación externa verificada en una rama aislada, con endpoint servidor y pruebas de firma, expiración, replay, rate-limit y cuenta existente.
2. Añadir modo web que comparte las vistas actuales, oculta el requisito de Telegram solo después de una sesión verificada y mantiene las mismas APIs de juego.
3. QA de inicio de sesión, carga de cuenta, navegación, Mercado, Trabajo, Imperio, Retiros (solo lectura/flujo existente), cierre de sesión y recuperación.
4. Añadir slots visuales vacíos, sin llamadas a Google.
5. Configurar dominio y cuenta publisher; revisión de políticas y consentimiento.
6. Integrar etiquetas de prueba oficiales solo después de aprobación/configuración; probar en navegador externo.
7. Revisar diff contra SHA base, validar que no cambian economía, tesorería, permisos ni lógica del juego.
8. Entregar preview y reporte de QA. Producción requiere autorización expresa posterior.

## 7. Fuera de alcance / guardas

- No tocar Make.
- No desplegar Edge Functions ni cambiar tablas, RLS, secretos, políticas o configuración de Supabase en esta fase.
- No cambiar saldos, ledger, economía, depósitos, retiros, tarifas, tesorería, energía, recompensas Adsun ni Moonetix.
- No activar anuncios en producción, no crear tráfico artificial ni recompensar clics/impresiones.
- No desplegar ni promover a producción sin autorización expresa.
- No afirmar que Google aprobó el sitio ni que el ingreso publicitario está habilitado.

## 8. Estado al crear este checkpoint

- Rama de trabajo creada desde SHA exacto de producción.
- Archivos inspeccionados: `index.html`, `app.js`, `telegram-auth.js`, `supabase/functions/telegram-register/index.ts`, `supabase/functions/game-api/index.ts` y puertas de lanzamiento 0425.
- Confirmado: el frontend actual requiere Telegram initData; backend actual valida Telegram initData y crea sesión Supabase; game-api requiere JWT Supabase y vincula al jugador mediante auth_user_id.
- No se modificó ningún archivo funcional ni servicio remoto.
- Próximos bloqueos externos: dominio propio conectado a Vercel; URLs permitidas de Telegram Login configuradas en BotFather; cuenta Google publisher y revisión de elegibilidad. Google indica que AdSense exige controlar el HTML del sitio y que la URL de alta debe ser un dominio estándar (los subdominios se aceptan solo en host partners concretos). El desarrollo de autenticación puede avanzar en rama, sin desplegarlo a Supabase hasta QA y autorización específica.

**Regla:** Telegram permanece intacto. La modalidad web comparte la cuenta existente y solo se habilita con identidad verificada. Los anuncios no aparecen durante el juego ni generan recompensas.


## 9. Implementación inicial de slots publicitarios — revisión 0429.1

**Cambios de código en rama aislada (no desplegados):**
- `index.html`: se reservaron tres contenedores inicialmente ocultos: Inicio (`home`), Mercado (`market`) e Imperio (`empire`).
- `style.css`: estilos mínimos para que los contenedores no alteren el diseño cuando están apagados.
- `publisher-ads.js`: cargador opt-in para Google Publisher Tag (GPT). No hace ninguna solicitud si no existe `window.IMPETU_PUBLISHER_ADS` con `enabled: true`, proveedor `gpt`, código de red, rutas de inventario y hostname autorizado. Bloquea siempre la carga dentro de Telegram.
- El cargador valida que cada ruta de inventario pertenezca al código de red configurado, usa lazy loading y no implementa auto-refresh.
- La demanda de AdSense debe vincularse desde la consola de Google Ad Manager; no se debe insertar además un segundo tag independiente de AdSense. Para una primera publicación pequeña, evaluar AdSense directo primero y vincularlo a Ad Manager solo cuando el inventario/operación lo justifique. Ad Manager no aporta una subasta propia predeterminada y añade configuración operativa.
- No hay IDs, código de red ni unidades publicitarias reales. La integración permanece apagada y no genera ingresos todavía.
- No se tocó autenticación, APIs de juego, Supabase, Make, economía, tesorería ni despliegue.
- El sitio gratuito de Vercel no debe considerarse elegible para AdSense hasta que Google confirme el dominio aceptado; la cuenta de publisher y la revisión del modelo de juego siguen pendientes.

**Estado técnico:** contenedores y cargador preparados, pero falta revisión de sintaxis/QA en navegador, configuración de publisher real, autenticación web segura y aprobación de Google. No promover a producción.
