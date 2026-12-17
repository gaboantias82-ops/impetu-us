# ÍMPETU US — Checkpoint 037.28

**Rama:** `hotfix/impetu-0379-telegram-webview-stability`  
**Commit:** `786909b5da26dfda4ccd9e1d1eebbac054e22dac`  
**Frontend cache keys:** `app.js?v=20261216-impetu03728`, `style.css?v=20261216-impetu03728`.

## Cambios

1. En “Comprar US” se añadió un botón destacado para copiar la dirección oficial BEP20.
2. La dirección se presenta en un contenedor de alto contraste, con salto de línea seguro para móviles.
3. El botón de copia solo se habilita cuando tesorería ha cargado una dirección BEP20 válida.
4. La copia usa Clipboard API y fallback compatible; muestra confirmación o instrucciones si el navegador bloquea el portapapeles.
5. Smoke check cubre presencia, activación condicional y estilos del botón de copia.

## Energía — estado seguro

El paquete sigue definido como **100 puntos por 1 USDT**, pero el cobro y la acreditación no se habilitan en este checkpoint. El servidor todavía aplica un máximo de 100 a la energía activa; vender un paquete sin una reserva separada e idempotente podría truncar puntos ya pagados. Falta implementar el libro/reserva de energía comprada, su consumo en servidor y la revisión manual de la solicitud antes de activar cobros.

## Seguridad

No se cambiaron tablas ni funciones Supabase. No se hicieron depósitos, retiros ni cobros reales. No se modificó Make ni producción.
