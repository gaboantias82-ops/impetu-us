# ÍMPETU US — Checkpoint 0431: Metaetiqueta de verificación AdSense

Fecha: 2026-12-23

## Cambio realizado
- Se añadió en el bloque `<head>` de `index.html` la metaetiqueta de cuenta de AdSense:
  `<meta name="google-adsense-account" content="ca-pub-2445815413876711">`
- Archivo actualizado en la rama aislada `feature/impetu-0429-web-external-ads`.
- Commit de instalación: `2e4c0b735a5ae2bacfa009ed63d14849a3ce16fd`.
- Se volvió a leer el archivo desde GitHub y se confirmó la presencia exacta de la etiqueta.

## Límites respetados
- No se desplegó en Vercel ni se modificó producción.
- No se tocó Supabase, Edge Functions, Make, tesorería, economía, balances, pagos, depósitos ni retiros.
- No se activaron anuncios ni se añadieron unidades publicitarias.
- La rama está 10 commits por delante y 0 por detrás del commit base de producción `659d65c24509ecce5483b183c31c47eb5673fac6`.

## Pendiente
1. Autorizar explícitamente el despliegue para que la etiqueta llegue al sitio público (sin ello, la verificación de Google no podrá encontrarla).
2. Una vez publicada, volver a AdSense y pulsar «Verificar».
3. Esperar el resultado de Google; la presencia de la etiqueta no garantiza aprobación del sitio ni elegibilidad para anuncios.
