# ÍMPETU US — Fase 4: puertas de lanzamiento

**Estado:** checklist de control interno actualizado al 2026-12-21. El dominio público está desplegado; la disponibilidad web no equivale a autorización legal para operar servicios financieros o habilitación mundial. Mantener separadas la experiencia de juego y las operaciones económicas hasta cerrar sus controles.

## Puertas técnicas

- [x] Rama de trabajo aislada; no modificar ramas de producción durante esta consolidación.
- [x] Controles de acceso, RLS, rate limiting, idempotencia y separación de tesorería revisados en las auditorías registradas.
- [x] Depósitos y retiros BEP20; pagos manuales, sin payout automático.
- [x] Corrección de cálculo de retiros: neto = bruto menos 20 % de mantenimiento; desbloqueo del 10 % se paga aparte y no se descuenta de nuevo.
- [x] Acciones sociales conectadas con identificadores idempotentes.
- [x] Acciones de subastas retiradas de la API y del cron; cero subastas activas comprobadas en producción y staging en la auditoría registrada.
- [x] Al salir de Trabajo, el minijuego cancela la sesión activa sin premio ni consumo de energía.
- [x] Adsun Reward integrado y confirmado funcionalmente por el operador; recompensa de energía, no US/USDT.
- [ ] QA adicional de Adsun: inventario exacto de datos, consentimiento/avisos, políticas del proveedor y registro de eventos.
- [ ] Moonetix: mantener deshabilitado hasta completar QA y aprobación expresa; no habilitar por defecto.
- [x] Deployment de producción registrado como READY en Vercel: alias https://impetu-us-game.vercel.app, deployment dpl_FaBiBmzDfzHkFq9VNBV7q8qanC7M, commit ae2092bc649bd3f66f2a8014106473d8f3e15ef2.
- [ ] Ejecutar una ronda de aceptación de la versión desplegada en Telegram, centrada en cambios nuevos y regresiones; no repetir pruebas ya cerradas.
- [ ] Confirmar monitoreo, alertas, copias de seguridad y procedimiento de recuperación.
- [ ] Revisar el aviso de contraseña filtrada de Supabase Auth y decidir su activación tras evaluar el impacto.

## Puertas legales y de cumplimiento

- [x] Identificación declarada por el operador: persona natural, Jesus Gabriel Antias Espinoza.
- [x] Correo de soporte/privacidad proporcionado: gaboantias82@gmail.com.
- [x] Edad mínima declarada: 18 años.
- [ ] Verificar correo y capacidad real de atender reclamaciones.
- [ ] Confirmar domicilio legal y documentación/estado del registro del operador (el usuario informa que está en proceso).
- [ ] Obtener revisión legal en Venezuela y en cada territorio donde se pretendan ofrecer funciones económicas.
- [ ] Definir lista concreta de países permitidos y restringidos; no anunciar disponibilidad mundial.
- [ ] Definir requisitos de identidad, prevención de lavado, sanciones y controles antifraude que resulten aplicables.
- [ ] Revisar fiscalidad, protección al consumidor, publicidad y tratamiento de activos digitales.
- [ ] Aprobar términos, privacidad, política de depósitos/retiros y procedimiento de reclamaciones.
- [ ] Completar inventario de datos de Adsun y proveedores, bases legales, retención y transferencias internacionales.
- [ ] Definir el procedimiento de derechos de privacidad y canal de contacto.

## Puertas de tesorería

- [ ] Confirmar respaldo líquido suficiente para el volumen previsto y el periodo inicial de regulación de cinco días.
- [ ] Confirmar dirección BEP20 y contrato/token USDT en la interfaz oficial justo antes de abrir depósitos.
- [ ] Definir horarios, plazos operativos, límites por jugador y escalamiento de incidencias.
- [ ] Definir fecha/hora de inicio, zona horaria y regla de orden de la cola inicial de cinco días.
- [ ] Definir tratamiento del desbloqueo del 10 % en solicitudes rechazadas/canceladas y cualquier reembolso.
- [ ] Ejecutar pruebas finales sin transferir fondos reales; cualquier prueba con fondos reales requiere autorización expresa y un plan separado.
- [ ] Mantener retiros sujetos a revisión manual, disponibilidad de fondos y aprobación expresa del operador.

## Puertas de lanzamiento

- [x] Dominio público desplegado y deployment READY verificado en el registro indicado arriba.
- [ ] Revisar funcionamiento desde Telegram en dispositivos móviles y carga en redes lentas en la versión desplegada.
- [ ] Confirmar textos, moneda, red, comisiones, importes y estados de cada operación.
- [ ] Publicar términos, privacidad y política de depósitos/retiros únicamente después de completar datos y aprobación legal.
- [ ] Publicar notas de versión y canal de soporte operativo.
- [ ] Activar o ampliar operaciones económicas solo mediante aprobación expresa del operador y tras cerrar las puertas legales y de tesorería.

## Decisiones del operador — marcar o responder

- [ ] **Domicilio legal:** proporcionar dirección que deba figurar en documentos públicos, o indicar el domicilio comercial/legal que recomiende el asesor.
- [ ] **Registro:** confirmar cuando exista constancia/documento y el nombre exacto bajo el que se operará.
- [ ] **Territorios:** aprobar una lista concreta de países permitidos/restringidos después de revisión legal.
- [ ] **Periodo de cinco días:** fijar fecha y hora de inicio y zona horaria.
- [ ] **Desbloqueo:** aprobar por escrito cuándo se devuelve o no el 10 % si una solicitud no llega a completarse.
- [ ] **Plazos de retiro:** establecer plazo orientativo después del periodo inicial y condiciones de demora.
- [ ] **Límites:** definir importes máximos por jugador/día y volumen total diario, según liquidez real.
- [ ] **Soporte:** confirmar que gaboantias82@gmail.com está activo y atendido.
- [ ] **Asesoría:** designar abogado/asesor competente para revisar juegos, activos digitales, pagos, privacidad y publicidad.

## Fuera de esta fase

- Make permanece sin cambios.
- ÍMPETU AI y Membresías/VIP permanecen fuera del producto.
- Moonetix permanece deshabilitado hasta QA y aprobación.
- No añadir nuevos proveedores de anuncios ni campañas sin revisar privacidad y contrato.
- No desplegar cambios de esta rama a producción sin autorización expresa del operador.
