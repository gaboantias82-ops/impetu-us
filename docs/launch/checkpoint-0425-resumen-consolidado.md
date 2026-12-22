# ÍMPETU US — Resumen maestro consolidado
**Checkpoint:** 0425  
**Fecha:** 2026-12-22  
**Estado:** RELEASE CANDIDATE 0425. Pruebas funcionales reportadas exitosas por el operador. Asuntos legales y de privacidad expresamente EN REVISIÓN; este estado no es aprobación legal ni autorización para operar servicios financieros.

Este documento es la referencia única de las decisiones del operador incorporadas al checkpoint 0425. Los documentos detallados están en `docs/legal/` y el checklist de puertas en `docs/launch/fase-4-puertas-de-lanzamiento.md`.

## 1. Respuestas confirmadas por el operador
1. Domicilio: domicilio personal. Se solicita anonimato público; nombre legal y dirección personal no se incluyen en la documentación pública de este checkpoint. La confidencialidad no elimina divulgaciones legalmente obligatorias.
2. Registro: trámite todavía no iniciado.
3. Territorios: países seleccionados donde el servicio sea legal. La lista concreta de países permitidos/restringidos sigue pendiente de evaluación y configuración.
4. Inicio de la cola inicial: publicación oficial del lanzamiento.
5. Desbloqueo del 10 %: devolverlo cuando el error que impide completar el retiro sea directamente atribuible a ÍMPETU, después de verificar y registrar la incidencia.
6. Plazo orientativo: 1–3 días hábiles después del periodo inicial de cinco días, por orden de recepción y sujeto a revisión, incidencias y tesorería.
7. Límite máximo: no se fija un límite máximo; cada operación está sujeta a tesorería disponible y controles.
8. Correo: gaboantias82@gmail.com, confirmado activo por el operador.
9. Revisión legal: pendiente; el operador confirma que todavía no se ha realizado.

## 2. Reglas económicas vigentes en documentación
- Referencia de conversión: 1.000 US = 1 USDT.
- Retiro mínimo: 10 USDT brutos.
- Mantenimiento: 20 % del importe bruto.
- Neto previsto: 80 % del bruto.
- Desbloqueo adicional: 10 % del bruto, transferido aparte; no se resta por segunda vez del saldo ni del neto.
- Red: BEP20 exclusivamente.
- Depósitos y pagos: revisión/aprobación manual; no hay acreditación automática ni payout automático.
- Ejemplo: 10 USDT brutos → 2 USDT mantenimiento → 8 USDT netos, más 1 USDT de desbloqueo separado.
- Adsun Reward: recompensa energía validada, nunca US/USDT.
- Moonetix: deshabilitado hasta completar QA y recibir aprobación expresa.

## 3. Periodo inicial y tiempos
El periodo de cinco días empieza en la publicación oficial del lanzamiento. Las solicitudes se mantienen en cola durante ese periodo. Después, el objetivo comunicado es 1–3 días hábiles, no una garantía incondicional: depende de revisión manual, verificación, incidencias de red y tesorería. Antes de abrir el flujo deben quedar fijadas la fecha/hora exacta, zona horaria y marca de tiempo del servidor.

## 4. Privacidad y anonimato
La documentación pública no contiene nombre legal ni dirección personal del operador. No debe prometerse anonimato absoluto. La identidad real puede ser necesaria para proveedores, autoridades, procesos de verificación o divulgaciones exigidas por ley. Debe determinarse legalmente qué datos se pueden mantener privados y cuáles deben revelarse.

## 5. Puertas todavía abiertas — bloquean publicación/operación
- Revisión legal completa de términos, privacidad, pagos, activos digitales, juego, publicidad, consumo, AML/sanciones e impuestos.
- Iniciar/confirmar registro y determinar las divulgaciones obligatorias del operador.
- Definir y configurar una lista concreta de países permitidos y bloqueados.
- Verificar datos reales compartidos con Adsun y sus documentos contractuales/avisos.
- Implementar y probar el proceso de devolución del desbloqueo por error atribuible a ÍMPETU, con destino, plazo, evidencia y auditoría.
- Confirmar tesorería/liquidez, monitoreo, procedimiento de incidentes y dirección/token BEP20.
- Fijar zona horaria y marca de tiempo de cola.
- QA de Moonetix antes de cualquier activación.
- Cerrar pruebas de aceptación en Telegram, móviles, monitoreo, backups y recuperación.
- Revisar el aviso de protección contra contraseñas filtradas de Supabase Auth.

## 6. Estado de pruebas y versión candidata
El operador confirma que las pruebas realizadas han sido exitosas. Esta aceptación se registra como confirmación del operador y no como auditoría independiente ni como certificación de todos los entornos. La versión 0425 queda consolidada como candidata para montaje del juego. Los pendientes legales se mantienen en revisión; las funciones de dinero real y tesorería conservan sus puertas de control.

## 7. Límites de este checkpoint
- Rama aislada: `checkpoint/impetu-0424-public-docs`.
- Cambios solo documentales Markdown; no frontend, Supabase, Make, configuración de tesorería ni producción.
- No se ha desplegado ni mezclado a producción.
- La disponibilidad técnica de un deployment READY no implica autorización legal ni apertura de operaciones.
- Los tres documentos legales siguen siendo borradores operativos hasta completar revisión y aprobación profesional.

## 8. Archivos de referencia
- `docs/legal/terminos-y-condiciones-borrador.md`
- `docs/legal/politica-de-privacidad-borrador.md`
- `docs/legal/politica-de-depositos-y-retiros-borrador.md`
- `docs/launch/fase-4-puertas-de-lanzamiento.md`

**Conclusión:** checkpoint 0425 es la versión documental consolidada de las decisiones del operador. No debe etiquetarse como “legalmente definitivo” ni utilizarse para abrir operaciones hasta cerrar las puertas indicadas.
