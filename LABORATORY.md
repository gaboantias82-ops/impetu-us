# ÍMPETU US — Laboratorio IMPETU-013

## Propósito
El laboratorio es el único lugar donde se integran y prueban cambios antes de considerar una publicación. La versión estable protegida es IMPETU-012, commit `ddf6ac41bfdd89a55acbaa595681ca0b9d1f881f`, conservada en `backup/impetu-012-estable`.

## Entornos
- Producción: `https://impetu-us-game.vercel.app`; no se modifica durante el trabajo del laboratorio.
- Base estable: `backup/impetu-012-estable`; solo lectura, punto de restauración.
- Laboratorio: `lab/impetu-013-laboratorio`; toda modificación nueva comienza aquí.
- Vistas previas Vercel: deben usar el proyecto Supabase de pruebas. Confirmar el hostname y el entorno antes de cualquier prueba autenticada.
- Supabase producción: no ejecutar migraciones, escrituras de prueba, pagos ni acreditaciones desde el laboratorio.

## Reglas de integración
1. Cambios pequeños, aislados y reversibles; una función o grupo estrechamente relacionado por entrega.
2. No fusionar ramas de diagnóstico antiguas completas. Comparar cada cambio con IMPETU-012 y rescatar solo commits/fragmentos comprendidos y probados.
3. No modificar el ciclo de arranque de Telegram, autenticación o navegación junto con cambios visuales/funcionales.
4. No introducir polling continuo, listeners duplicados, renderizados duplicados ni consultas concurrentes sin guardas.
5. Cargar secciones y datos pesados solo cuando el usuario abra esa sección.
6. Toda operación de saldo, XP, inventario, energía, depósitos o retiros debe ser autoritativa en servidor e idempotente.
7. Las migraciones son aditivas, numeradas, revisadas y probadas en staging. Nunca aplicar automáticamente una migración desde CI.
8. No exponer secretos. El frontend solo puede contener la clave publicable; service-role, claves de proveedor y RPC privados permanecen en secretos del servidor.
9. No activar transferencias, retiros automáticos, acreditaciones automáticas ni compras reales.
10. No tocar Make ni reintroducir ÍMPETU AI.

## Puertas obligatorias antes de aprobar
- CI verde: sintaxis JavaScript, referencias locales y controles básicos de configuración.
- Comparación revisada contra IMPETU-012; lista exacta de archivos y comportamiento cambiado.
- Preview READY construido desde el commit exacto que se prueba.
- Confirmar que la preview está conectada a Supabase staging, no producción.
- Pruebas manuales en Telegram Android: abrir/cerrar, permanecer 5 minutos, navegar entre Inicio/Trabajo/Imperio/Mercado/Perfil/Retiros, volver atrás, reabrir Perfil y alternar rápidamente entre pestañas.
- Pruebas de doble toque, mala conexión, respuesta lenta y retorno desde segundo plano.
- Revisar logs de errores de navegador/Edge Functions; distinguir rechazos de negocio 4xx esperados de fallos 5xx.
- Si Telegram se cierra, detener la integración, conservar logs y volver al último checkpoint estable.

## Orden de recuperación de funciones
1. Auditoría de diferencias y mapa de dependencias.
2. Arranque, autenticación y navegación: no cambiar comportamiento hasta disponer de pruebas de referencia.
3. Perfil e identidad.
4. Trabajo, energía, XP y sesiones.
5. Mercado e Imperio.
6. Retiro/tesorería informativa y revisión de seguridad.
7. Emblema y presentación, optimizados y cargados sin bloquear el arranque.

## Estado actual del laboratorio
- IMPETU-012 permanece como versión estable confirmada por el propietario, sin cambios.
- Rama de laboratorio: `lab/impetu-013-laboratorio`.
- Primeras optimizaciones aisladas implementadas:
  - La sección Retiros no solicita datos al iniciar; espera autenticación y apertura explícita de la pestaña.
  - El Imperio evita renderizar su DOM pesado mientras su panel permanece cerrado.
  - La función `treasury-diagnostics` de staging permite el origen estable de preview del laboratorio (versión desplegada 4).
- CI de laboratorio: sintaxis JavaScript y smoke checks automáticos; el último run registrado debe permanecer verde.
- Supabase staging `impetu-us-pruebas`: `ACTIVE_HEALTHY`; Edge Functions `game-api`, `telegram-register`, `deposit-api` y `treasury-diagnostics` están activas. La función de diagnóstico de tesorería se desplegó solo en staging.
- Las migraciones de staging incluyen el ajuste de regeneración de energía cada 5 minutos. No se aplicaron migraciones ni escrituras de prueba en producción.
- Los previews usan la configuración de staging por exclusión explícita de los hosts de producción; verificar el entorno antes de cada prueba autenticada.
- No se ha realizado todavía una prueba end-to-end desde un Mini App de Telegram de staging. La vista previa web no sustituye esa prueba.
- Los avisos de Supabase sobre RLS sin políticas son informativos mientras no existan grants de tabla a `anon`/`authenticated`; los dos permisos EXECUTE observados corresponden a funciones trigger no `SECURITY DEFINER`. Revisar y endurecer en una migración separada, sin cambios improvisados.
- No eliminar índices solo por aparecer como no utilizados en un entorno de pruebas con poco tráfico.
- Ningún cambio funcional ni migración de base de datos se considera aprobado por el mero hecho de pasar CI.


## Checkpoint IMPETU-015 — referencia IMPETU-011 auditada y mejoras seguras portadas

- Se inspeccionó la preview compartida por el propietario: commit de referencia `afed65300c836f2c8cb0a9815a4790df06dbf1c4`, rama histórica `test/impetu011-startup-audit-logo`.
- No se copió la rama completa: divergía de la base estable y contenía cambios experimentales de arranque/diagnóstico que no deben reintroducirse sin pruebas específicas en Telegram Android.
- Mejoras portadas solo al laboratorio:
  - Centro de energía informa correctamente regeneración de +1 punto cada 5 minutos, sin recargas de pago.
  - Trabajo muestra la misma regla de regeneración, sustituyendo el indicador antiguo de +10/h.
  - Imperio muestra la próxima producción estimada y el tiempo restante.
  - El polling del Imperio solo corre cuando su panel está abierto, la pestaña está visible y no existe otra consulta en curso.
  - Los identificadores de solicitud tienen alternativa compatible si `crypto.randomUUID` no está disponible.
- Mercado: se restauró el contenedor `marketView/marketMount` que faltaba en la base del laboratorio; el propietario confirmó que los artículos ya aparecen.
- Se verificó en Supabase staging que las migraciones de retiros, desbloqueo/reembolso, reserva de fondos y regeneración de energía cada 5 minutos ya están registradas. La función del servidor `impetu_empire_operation` procesa la regeneración en intervalos de 5 minutos. No se ejecutaron migraciones nuevas.
- Se confirmó que la producción sigue en el deployment estable `dpl_94uA8vgveV99SSypLxqsqRipeBnR`; ningún cambio de este checkpoint se publicó en producción.
- Build preview de laboratorio: `dpl_DDYAriPSGoQZSwvTFyhWM4yfEh9y`, commit `3a3e28b37b8bcc1b1304f3b9518e271374bc9edd`, estado READY.
- CI de laboratorio run `49078013692`: sintaxis JavaScript y smoke checks completados con éxito.
- Pendiente de aprobación manual: el propietario debe probar en Telegram la energía, el aviso de producción del Imperio y la navegación completa. Este checkpoint no autoriza publicación en producción.


## Checkpoint IMPETU-016 — conversión US a USDT visible en Retiros

- Se corrigió el estado contradictorio de la interfaz: la tarjeta ya no dice «NO ACTIVADO TODAVÍA»; informa que el cálculo de conversión está activo y que el retiro sigue sujeto a validación.
- Se actualizó la explicación de Retiros: tasa de referencia fija de 1.000 US = 1 USDT, aplicada al saldo US elegible al crear una solicitud.
- El módulo ahora muestra el saldo disponible en US y su equivalente de referencia en USDT (balanceUS / 1000).
- La lógica de conversión ya existía en withdrawals.js y en impetu_create_payout_request: divide el importe bruto entre 1.000, calcula mantenimiento del 20 %, desbloqueo separado del 10 % y reserva el bruto en US. Se mantuvo esa lógica sin duplicar conversiones ni crear una segunda billetera.
- No se ejecutaron migraciones ni escrituras en Supabase; no se modificaron banderas de tesorería ni se habilitaron transferencias. Los pagos siguen siendo manuales y sujetos a revisión.
- Cambios limitados a index.html y withdrawals.js en lab/impetu-013-laboratorio.
- Preview de código: commit 0f3bb8a710767ab1a7cdcb921cde4b91a4d2e28d, deployment dpl_8UfU3amjaFWTPJkjBo7ocGSdpqgd, estado READY, target Preview.
- Producción permanece sin cambios en el deployment estable dpl_94uA8vgveV99SSypLxqsqRipeBnR.
- Pendiente: validar visualmente en Telegram que el saldo US y el equivalente USDT se muestran correctamente y que el formulario sigue aplicando el mínimo de 10.000 US.


## Checkpoint IMPETU-017 — pantalla de entrada con emblema ÍMPETU US

- Se recuperó el emblema vectorial de marca (corona dorada, gema violeta y órbita ascendente) desde el historial del propio repositorio y se agregó como `assets/impetu-loading-emblem.svg`.
- `index.html` muestra el emblema, el nombre ÍMPETU US y el lema al entrar a la aplicación.
- Animación CSS autónoma de aproximadamente 1,06 segundos en total; no espera a Telegram Auth, Supabase, llamadas de red ni a la carga de datos.
- La capa usa `pointer-events:none`, no cambia navegación ni estado de autenticación y no introduce JavaScript, temporizadores, polling ni diagnósticos de arranque.
- Se evita reutilizar el arranque diagnóstico histórico que coincidió con los cierres de Telegram. Se reutiliza únicamente el recurso vectorial de marca y una animación CSS nueva y breve.
- Actualizado el parámetro de versión del CSS para evitar caché antigua.
- Cambios limitados a `assets/impetu-loading-emblem.svg`, `index.html` y `style.css` en la rama de laboratorio.
- Producción sigue sin cambios; pendiente validar visualmente en Telegram el tiempo de aparición y que no retrase la interacción.
