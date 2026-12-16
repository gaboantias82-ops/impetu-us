# ÍMPETU US — Checkpoint 037.26

**Rama:** `hotfix/impetu-0379-telegram-webview-stability`  
**Commit de referencia:** `820193b5bacaba844b245e57f46f91f44f6c89e4`  
**Frontend cache key:** `app.js?v=20261216-impetu03726`  
**Fecha de trabajo:** 2026-12-16.

## Cambios de este checkpoint

1. Las operaciones sociales del frontend envían `requestId`, requerido por la API para idempotencia. Esto cubre publicar/cancelar/comprar publicaciones, referidos y acciones de alianzas.
2. La sala de subastas se retiró del Mercado y de las acciones de creación/puja de `game-api`. La función `game-api` quedó en versión 16 en staging y producción; mantiene temporalmente un feed vacío para que el frontend antiguo no genere errores mientras se publica el frontend nuevo.
3. El cron `impetu-market-auction-settlement` quedó inactivo en ambos proyectos Supabase. La comprobación posterior encontró cero subastas activas en staging y producción.
4. Al salir de Trabajo durante un minijuego, se cancela la sesión activa del servidor; no se acredita premio ni se descuenta energía por abandonar.
5. El Centro de Energía vuelve a reflejar el modelo híbrido acordado: regeneración gratuita activa y recargas pagadas pendientes de definir y verificar. No se habilitaron cobros.
6. Se añadieron borradores internos de términos, privacidad y depósitos/retiros, además de las puertas de lanzamiento de la fase 4.
7. El Centro de Energía refleja regeneración gratuita más recargas pagadas futuras, sin activar cobros; los paquetes y precios siguen pendientes de definición.
8. La descripción de US se alineó con la economía ÍMPETU y su conversión elegible, sin presentarla como saldo exclusivamente interno.

## Validaciones

- Smoke checks de GitHub Actions para este commit: **SUCCESS**.
- Quality Gates: en cola al registrar este checkpoint. El commit anterior `d2d69a2ca08a2173e1ca8aa213d5a8cc93c7c301`, que contiene los cambios de código, pasó ambos workflows.
- Revisión estática: cero IDs HTML duplicados; las acciones de navegación existentes corresponden a vistas; no se detectaron referencias a la sala de subastas en la interfaz.
- Supabase: `game-api` versión 16 en staging y producción; feed de subastas vacío y sin acciones de creación/puja; cron de subastas inactivo en ambos entornos.
- No se realizaron transferencias reales ni se activaron pagos automáticos.

## Estado de despliegue frontend

El último deployment de Vercel confirmado sigue siendo el checkpoint 037.22, commit `84bed711654cde4631d7947bae02551b0599bc6e`, READY en staging. Los cambios 037.23–037.26 no deben considerarse desplegados: Vercel había rechazado nuevas builds por el límite de builds del plan Hobby. La publicación del frontend queda pendiente de que Vercel permita una nueva build y de verificar el deployment resultante.

## Pendientes reales para cerrar fases 1–4

- Desplegar el frontend 037.26 y validar únicamente los cambios nuevos en Telegram.
- Definir cantidad y precio de los paquetes de recarga de energía antes de implementar compras.
- Completar datos legales del operador, jurisdicción, edad mínima, contacto y plazos de conservación; obtener revisión profesional de recompensas convertibles a USDT, depósitos, retiros y, en particular, del desbloqueo separado del 10 %.
- Mantener depósitos/retiros bajo sus flags operativos actuales; los pagos siguen siendo manuales y los retiros no se deben abrir antes de la aprobación legal y de tesorería.
- Completar monitoreo, soporte, recuperación y aprobación final de lanzamiento.

## Fuera de alcance

La fase 5 —patrocinadores— permanece reservada al usuario. No se añadieron integraciones, offerwalls ni campañas.
