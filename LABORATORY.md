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

## Estado inicial
- IMPETU-012 permanece como versión estable confirmada por el propietario.
- IMPETU-013 crea el laboratorio y sus puertas automáticas iniciales.
- Ningún cambio funcional ni migración de base de datos se considera aprobado por el mero hecho de pasar CI.
