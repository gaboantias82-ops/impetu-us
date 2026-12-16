# ÍMPETU US — Política de depósitos y retiros (borrador interno)

**Estado:** borrador operativo para revisión legal y aprobación del operador.  
**Versión de trabajo:** 2026-12-16.

## 1. Red y activo

Las operaciones de tesorería definidas para esta versión usan USDT en **BEP20 (BNB Smart Chain)**. No usar TRC20 ni otra red. El jugador debe verificar que el activo y la dirección coinciden exactamente con las instrucciones mostradas por la aplicación.

## 2. Depósitos

1. El jugador consulta la dirección BEP20 vigente dentro de ÍMPETU US.
2. Envía el importe y conserva el TXID.
3. Registra el depósito con importe y TXID.
4. El servidor verifica la transacción en blockchain, incluyendo token, red, dirección receptora, importe y confirmaciones requeridas.
5. Tesorería revisa y aprueba manualmente. El saldo US solo se acredita tras la aprobación correspondiente.

No se acredita por capturas, mensajes privados ni comprobantes no verificables. No se debe enviar dinero si la recepción aparece desactivada o si la dirección no está disponible.

## 3. Equivalencia

La equivalencia de referencia es **1.000 US = 1 USDT**. El saldo US se mantiene en la economía del juego; la conversión a USDT solo aplica al saldo elegible y cuando los retiros estén formalmente habilitados.

## 4. Retiros

- Mínimo bruto: 10.000 US (10 USDT).
- Mantenimiento: 20 % del importe bruto.
- Neto previsto: 80 % del bruto.
- Desbloqueo: 10 % del importe bruto, transferido por separado en cada solicitud.
- El desbloqueo no se descuenta una segunda vez del saldo US.
- Red de destino: BEP20.
- El pago al jugador lo realiza manualmente el administrador tras verificar la solicitud y aprobarla.
- No hay pagos automáticos.

Ejemplo: 10 USDT brutos → 2 USDT de mantenimiento → 8 USDT netos; desbloqueo separado de 1 USDT.

## 5. Revisión, rechazo y reembolso

Cada solicitud debe reservar el importe bruto una sola vez. La aprobación exige que el desbloqueo haya sido verificado. Un rechazo debe liberar la reserva una sola vez. Si el desbloqueo fue verificado y corresponde reembolsarlo según el motivo y la política aprobada, el reembolso se realiza manualmente y se registra con TXID. Los plazos, motivos válidos y excepciones deben completarse antes del lanzamiento.

## 6. Periodo inicial de regulación

El plan de lanzamiento contempla cinco días de regulación de tesorería. Antes de publicar, se debe definir exactamente si se limita la recepción, el procesamiento o la disponibilidad de retiros durante ese periodo, y comunicarlo sin ambigüedad.

## 7. Protección del jugador

La interfaz debe mostrar el importe bruto, mantenimiento, neto, desbloqueo separado, red, dirección, estado, TXID y advertencia de irreversibilidad antes de que el jugador transfiera fondos. Nunca se deben solicitar claves privadas ni frases semilla.

## 8. Estado operativo

Las solicitudes de retiro permanecen desactivadas hasta que el operador apruebe expresamente el lanzamiento, exista liquidez suficiente, se haya validado la política legal y se complete la prueba final en un entorno controlado. Ningún documento de preparación habilita por sí solo pagos reales.
