# ÍMPETU US — Checkpoint 037.27

**Rama:** `hotfix/impetu-0379-telegram-webview-stability`  
**Commit de referencia:** `ca0c79849c3c1475e52888e63bdde67f8b626d75`  
**Frontend cache keys:** `app.js?v=20261216-impetu03727`, `style.css?v=20261216-impetu03727`.

## Cambios

1. Paquete base de energía definido: **100 puntos por 1 USDT**.
2. Se agregó una tarjeta visual de “Núcleo de energía” con el arte SVG existente `assets/impetu-core.svg`.
3. Se añadió una vista previa interactiva del paquete. Solo muestra los términos y un aviso explícito de que no se inició ningún cobro ni se modificó el saldo.
4. Se amplió la paleta del juego con violeta, azul eléctrico, cian, dorado y acentos rosa/verde, manteniendo la base oscura azulada.
5. Se añadieron animaciones CSS ligeras al núcleo y sus órbitas, con soporte para `prefers-reduced-motion`. No se añadieron librerías de animación ni dependencias nuevas.
6. Se mantuvieron las ilustraciones SVG locales de ciudad, núcleo y misión; el CSS existente las usa en Inicio, Imperio, Trabajo, Mercado y Perfil.

## Validaciones

- GitHub Actions “ÍMPETU US smoke checks”: SUCCESS.
- GitHub Actions “ÍMPETU Laboratory Quality Gates”: SUCCESS.
- Se verificó estáticamente que el botón abre/cierra la vista previa y que no llama a la API de pagos.
- No se modificaron saldos, no se realizaron transferencias y no se habilitaron compras reales.

## Pendiente antes de vender recargas reales

La energía activa está limitada actualmente a 100 puntos en la lógica del servidor. Para que un jugador reciba los 100 puntos completos aunque ya tenga energía disponible, debe implementarse un depósito de energía comprada separado de la energía gratuita (o una reserva de energía), con consumo e idempotencia en servidor. No activar cobros hasta que esto esté implementado y probado; de lo contrario, el límite de 100 podría recortar parte de una recarga comprada.

## Vista previa de despliegue

Vercel confirmó un preview READY en el commit `dd23bc26a5df92266ff3d2b8e9e0c0fdef6b21fe`, pero es anterior al commit final 037.27 y no contiene todos los cambios de JavaScript/CSS. Un nuevo deployment fue bloqueado por el límite diario de la API de Vercel (retryAfter 86400). No se debe presentar ese preview anterior como la versión final 037.27.

## Fuera de alcance

No se habilitaron pagos reales. No se modificó producción frontend. Patrocinadores/fase 5 permanecen fuera de este checkpoint.
