# ÍMPETU US — Checkpoint 0430: AdSense, dominio Vercel y preparación inicial

**Fecha:** 2026-12-23  
**Rama:** `feature/impetu-0429-web-external-ads`  
**Baseline de producción protegido:** `659d65c24509ecce5483b183c31c47eb5673fac6`  
**Producción:** no modificada.  
**Supabase / Make / tesorería / economía:** no modificados.

## 1. Resultado de la comprobación del dominio

Dominio actual: `impetu-us-game.vercel.app`.

- La Public Suffix List oficial vigente consultada el 2026-12-23 incluye `vercel.app` como sufijo público (entrada de Vercel).
- La documentación oficial de AdSense sobre su gestión de sitios indica que pueden añadirse dominios y subdominios de plataformas incluidas en la Public Suffix List, además de sitios de partners de AdSense.
- Por tanto, el dominio actual tiene una vía documentada para intentar añadirse como sitio en AdSense sin comprar ahora un dominio propio.
- Esto solo resuelve la condición de formato/registro del sitio; **no equivale a aprobación**, no garantiza que Google acepte la solicitud inicial desde el flujo de alta y no garantiza anuncios ni ingresos.
- Si el formulario inicial no acepta la URL, crear/continuar la cuenta de AdSense sin añadir un sitio y probar luego desde **Sitios → Añadir sitio**. No comprar un dominio solo por anticipación.
- Si Google rechaza específicamente el subdominio, guardar el mensaje exacto y decidir entonces si hace falta dominio propio.

Fuentes consultadas:
- Google AdSense — Site management: https://support.google.com/adsense/answer/12170421
- Google AdSense — URL al crear cuenta: https://support.google.com/adsense/answer/2784438
- Public Suffix List oficial: https://publicsuffix.org/list/public_suffix_list.dat
- Entrada `vercel.app` bajo Vercel en la lista vigente.

## 2. Revisión de políticas

Google Publisher Restrictions define como contenido de apuestas en línea determinados juegos en los que se paga o arriesga dinero u otros elementos de valor para tener la oportunidad de ganar dinero o premios según el resultado. La misma página enumera países para los que esa restricción concreta no se aplica a inventario servido a usuarios ubicados allí, incluidos Estados Unidos y otros mercados. Esa excepción no significa aprobación automática ni elimina las demás políticas de Google o las leyes locales.

ÍMPETU contempla US convertible a USDT y retiros. Google debe evaluar el funcionamiento real, el acceso por país y la relación entre pagos, riesgo y premios. No se debe ocultar ni describir de forma engañosa la economía. Mantener anuncios apagados hasta confirmar elegibilidad y países permitidos.

Fuente: https://support.google.com/adsense/answer/10437795

## 3. Cambio de implementación en la rama aislada

Se actualizó `publisher-ads.js` para preparar **AdSense directo** como primera fase, en lugar de activar Google Publisher Tag/Ad Manager en esta primera etapa.

Características:
- Apagado por defecto: requiere `enabled: true`, `provider: "adsense"`, publisher ID real `ca-pub-...`, IDs reales de unidades y hostname permitido.
- Bloquea toda solicitud cuando detecta `Telegram.WebApp`.
- Solo reconoce los tres slots existentes: Inicio, Mercado e Imperio.
- Carga el script oficial de AdSense una sola vez y activa cada unidad al aproximarse al viewport.
- No implementa refresh, interstitials, popups ni incentivos por clic.
- No hay publisher ID ni IDs de bloques en el repositorio; por tanto, no se envían solicitudes ni se muestran anuncios.
- Se ejecutó `node --check publisher-ads.js` correctamente.
- El cambio está únicamente en la rama aislada y no se ha desplegado.

La integración debe usar el código oficial que se obtenga desde la cuenta de AdSense y los IDs reales de cada unidad. Google documenta el formato asíncrono y adaptable en: https://support.google.com/adsense/answer/12003870 y https://support.google.com/adsense/answer/9183460

## 4. Pendientes para ponerlo en marcha

### A. Cuenta y revisión de Google — requiere acción del propietario
1. Entrar en https://adsense.google.com/start/ con la cuenta Google que será titular de los ingresos.
2. Si permite añadir el sitio, introducir `impetu-us-game.vercel.app` en Sitios.
3. Completar el método de verificación que Google solicite (etiqueta, código o ads.txt según la consola).
4. Esperar el resultado de revisión y conservar el estado/mensaje exacto.
5. Completar datos de pagos e identidad directamente en Google; no compartir contraseñas ni códigos con terceros.

### B. Preparación del sitio antes de revisión
1. Publicar una página pública informativa de ÍMPETU con contenido original suficiente: descripción clara del juego, funcionamiento, soporte y contacto.
2. Publicar páginas accesibles de privacidad, cookies/consentimiento, términos y reglas del juego; describir con transparencia US, conversión y retiros.
3. Asegurar que Google pueda rastrear las páginas que deben revisar; no depender solo de una pantalla de inicio de sesión de Telegram.
4. Confirmar que el sitio está estable, navegable y no parece una página vacía/en construcción.
5. Revisar los países en que se ofrecerá el juego y los anuncios; respetar restricciones legales y de publisher.

### C. Acceso web seguro — desarrollo pendiente
La aplicación actual exige `Telegram.WebApp.initData`. La modalidad externa debe incorporar autenticación de Telegram verificada en servidor y vincular la sesión con el mismo jugador/Supabase Auth. No aceptar IDs o saldos enviados por el navegador como identidad. Este trabajo aún no está implementado y requiere diseño, pruebas y autorización separada antes de tocar Supabase.

### D. QA y publicación
1. Probar autenticación y navegación web sin tocar el flujo de Telegram.
2. Probar que los slots permanecen vacíos cuando no hay configuración y que no hay llamadas publicitarias.
3. Cuando Google apruebe el sitio, configurar publisher ID y unidades reales en el entorno permitido.
4. QA visual/funcional, revisar políticas y consentimiento.
5. Entregar preview e informe; producción requiere autorización expresa.

## 5. Límites preservados

- No se modificó producción ni se creó un deployment.
- No se modificó Supabase, Edge Functions, RLS, secretos, Make, tesorería, balances, economía, retiros, depósitos, Adsun ni Moonetix.
- No se activaron anuncios ni se generaron impresiones.
- Ad Manager queda fuera de la primera fase; se reconsidera solo si AdSense directo está aprobado y existe una necesidad real de gestión avanzada.
- Telegram continúa sin anuncios Google.

**Estado del checkpoint:** dominio con vía documentada para intentar AdSense; loader AdSense preparado y apagado; aprobación, contenido público/privacidad, autenticación web, IDs oficiales, QA y despliegue siguen pendientes.
