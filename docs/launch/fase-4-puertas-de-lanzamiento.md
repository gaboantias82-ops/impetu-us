# ÍMPETU US — Fase 4: puertas de lanzamiento

**Estado:** preparación documental y técnica; lanzamiento real bloqueado hasta cerrar las puertas marcadas.

## Puertas técnicas

- [x] Rama de trabajo aislada; no modificar `main` ni desplegar desde una rama incorrecta.
- [x] Controles de acceso, RLS, rate limiting, idempotencia y separación de tesorería revisados en las auditorías registradas.
- [x] Depósitos y retiros BEP20; pagos manuales, sin payout automático.
- [x] Acciones sociales conectadas con identificadores idempotentes.
- [x] Acciones de subastas retiradas de la API y del cron; cero subastas activas comprobadas en producción y staging.
- [x] Al salir de Trabajo, el minijuego cancela la sesión activa sin premio ni consumo de energía.
- [ ] Publicar el último frontend en Vercel cuando el límite de builds permita crear un deployment.
- [ ] Ejecutar una sola ronda de aceptación de la versión desplegada en Telegram, centrada en cambios nuevos y regresiones; no repetir las pruebas ya cerradas.
- [ ] Confirmar monitoreo, alertas, copias de seguridad y procedimiento de recuperación.

## Puertas legales y de cumplimiento

- [ ] Identificar al operador legal, domicilio, entidad o persona responsable y jurisdicción aplicable.
- [ ] Obtener revisión legal sobre recompensas convertibles a USDT, depósitos, desbloqueos, mantenimiento, retiros, mercado entre jugadores y posible clasificación regulatoria.
- [ ] Determinar edad mínima, territorios permitidos y restricciones geográficas.
- [ ] Definir requisitos de identidad, prevención de lavado, sanciones y controles antifraude que resulten aplicables.
- [ ] Revisar fiscalidad, protección al consumidor, publicidad y tratamiento de activos digitales.
- [ ] Aprobar términos, privacidad, política de depósitos/retiros y procedimiento de reclamaciones.
- [ ] Publicar datos de contacto reales para soporte, privacidad y disputas.

## Puertas de tesorería

- [ ] Confirmar respaldo líquido suficiente para el volumen previsto y el periodo inicial de regulación de cinco días.
- [ ] Confirmar la dirección BEP20 y el contrato de USDT en la interfaz oficial justo antes de abrir depósitos.
- [ ] Definir horarios, plazos operativos, límites por jugador y escalamiento de incidencias.
- [ ] Ejecutar pruebas finales sin transferir fondos reales; cualquier prueba con fondos reales requiere autorización expresa y un plan separado.
- [ ] Mantener los retiros desactivados hasta que se aprueben todas las puertas anteriores.

## Puertas de lanzamiento

- [ ] Desplegar el commit revisado y confirmar que el alias apunta al entorno esperado.
- [ ] Revisar el funcionamiento desde Telegram en dispositivos móviles y la carga en redes lentas.
- [ ] Confirmar textos, moneda, red, comisiones, importes y estados de cada operación.
- [ ] Publicar notas de versión y canal de soporte.
- [ ] Activar depósitos y, en una etapa posterior, retiros solo mediante aprobación expresa del operador.

## Fuera de esta fase

Los patrocinadores pertenecen a la fase 5 y quedan fuera de este trabajo. No añadir proveedores, offerwalls, anuncios ni campañas en esta fase.
