# ÍMPETU US — Política de depósitos y retiros (versión operativa consolidada)

**Estado:** documento interno consolidado; requiere aprobación del operador y revisión legal antes de publicarse como política definitiva.  
**Versión:** 2026-12-21.  
**Operador declarado:** persona natural; registro en proceso.  
**Contacto operativo:** gaboantias82@gmail.com (verificar disponibilidad).

## 1. Red y activo

Las operaciones de tesorería definidas para esta versión usan USDT en **BEP20 (BNB Smart Chain)**. No usar TRC20 ni otra red. El jugador debe verificar que el activo y la dirección coinciden exactamente con las instrucciones mostradas por la aplicación.

## 2. Depósitos

1. El jugador consulta la dirección BEP20 vigente dentro de ÍMPETU US.
2. Envía el importe y conserva el TXID.
3. Registra el depósito con importe y TXID.
4. El sistema verifica la transacción en blockchain, incluyendo token, red, dirección receptora, importe y confirmaciones requeridas.
5. Tesorería revisa y aprueba manualmente. El saldo US solo se acredita tras la aprobación correspondiente.

No se acredita por capturas, mensajes privados ni comprobantes no verificables. No se deben enviar fondos si la recepción aparece desactivada o si la aplicación no muestra instrucciones vigentes. Nunca se deben compartir claves privadas ni frases semilla.

## 3. Equivalencia

La equivalencia de referencia es **1.000 US = 1 USDT**. El saldo US forma parte de la economía del juego; su conversión o retiro se limita al saldo elegible y a las solicitudes aprobadas conforme a las reglas vigentes, la revisión manual y la disponibilidad de tesorería. Esta equivalencia no promete rendimiento ni liquidez ilimitada.

## 4. Retiros

- Mínimo bruto: **10.000 US (10 USDT)**.
- Mantenimiento: **20 % del importe bruto**.
- Neto previsto: **80 % del bruto**.
- Desbloqueo: **10 % del importe bruto**, transferido por separado en cada solicitud.
- El desbloqueo no se descuenta una segunda vez del saldo US ni del neto.
- Red de destino: **BEP20**.
- El pago al jugador lo realiza manualmente el administrador tras verificar y aprobar la solicitud.
- No hay pagos automáticos.

Ejemplos:
- 10 USDT brutos → 2 USDT de mantenimiento → 8 USDT netos; desbloqueo separado de 1 USDT.
- 100 USDT brutos → 20 USDT de mantenimiento → 80 USDT netos; desbloqueo separado de 10 USDT.

Cualquier coste adicional de red solo puede cobrarse si se informa claramente antes de confirmar y corresponde a un coste real. La interfaz debe mostrar bruto, mantenimiento, neto, desbloqueo separado, red y destino antes de que el jugador confirme.

## 5. Cola inicial de cinco días y orden de procesamiento

Durante los primeros **cinco días** del periodo inicial definido por el operador, las solicitudes se acumulan en una cola. Una vez transcurrido ese periodo, el procesamiento comienza **por orden de recepción**, sujeto a revisión administrativa manual, verificación de requisitos y disponibilidad de fondos.

El inicio del procesamiento no equivale a una promesa de pago en una fecha concreta. Si una solicitud requiere información adicional, presenta señales de riesgo o no cumple los requisitos, puede quedar en revisión o ser rechazada conforme a una política publicada. La interfaz debe indicar el estado real y evitar mensajes que prometan pago inmediato.

**Dato operativo que debe fijarse antes de publicar:** fecha/hora de inicio del periodo de cinco días, zona horaria, tratamiento de solicitudes recibidas durante el periodo, criterio de orden (marca de tiempo del servidor) y canal de notificación de incidencias.

## 6. Revisión, rechazo y devolución

Cada solicitud debe reservar el importe bruto una sola vez. La aprobación exige que el desbloqueo haya sido verificado. Un rechazo debe liberar la reserva una sola vez y dejar constancia de su motivo.

No se debe prometer devolución automática del desbloqueo. El tratamiento de ese importe ante solicitudes rechazadas, canceladas, duplicadas o incompletas debe definirse expresamente, informarse antes del pago y registrarse manualmente cuando corresponda. Los plazos y motivos válidos siguen pendientes de aprobación.

## 7. Protección del jugador

La interfaz debe mostrar el importe bruto, mantenimiento, neto, desbloqueo separado, red, dirección, estado, TXID y advertencia de irreversibilidad antes de que el jugador transfiera fondos. Nunca se deben solicitar claves privadas ni frases semilla. El jugador debe verificar la red y dirección en cada operación.

## 8. Controles operativos

- Los depósitos requieren verificación y aprobación manual.
- Los retiros requieren revisión y pago manual del administrador.
- La acreditación automática de depósitos permanece desactivada según la configuración operativa registrada.
- No se debe abrir recepción si la dirección/token no se han comprobado en la interfaz oficial.
- No se deben activar retiros sin liquidez suficiente, monitoreo, procedimiento de incidencias y aprobación expresa del operador.
- Las pruebas de producción no deben transferir fondos reales sin autorización específica y plan separado.

## 9. Aprobaciones pendientes

Antes de presentar esta política como definitiva, aprobar: domicilio y datos del operador, revisión legal, territorios admitidos, calendario exacto de los cinco días, plazos orientativos, límites por jugador, tratamiento del desbloqueo, motivos de rechazo, reembolsos, reclamaciones y costes de red.

**Este documento no habilita por sí solo depósitos ni retiros ni constituye una garantía de disponibilidad de fondos.**