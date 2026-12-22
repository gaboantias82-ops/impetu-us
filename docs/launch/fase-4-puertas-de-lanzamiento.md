# ÍMPETU US — Fase 4: puertas de lanzamiento

**Estado:** RELEASE CANDIDATE 0425 — 2026-12-22. Pruebas funcionales reportadas exitosas por el operador. Revisión legal separada y marcada EN REVISIÓN; no se afirma aprobación regulatoria ni apertura automática de operaciones económicas.

## Puertas técnicas
- [x] Mantener rama de trabajo aislada; no modificar ramas de producción durante esta consolidación.
- [x] Controles de acceso, RLS, rate limiting, idempotencia y separación de tesorería revisados en auditorías registradas.
- [x] Depósitos/retiros BEP20; pagos manuales, sin payout automático.
- [x] Cálculo de retiro: 20 % mantenimiento; neto 80 %; desbloqueo 10 % pagado aparte.
- [x] Adsun Reward integrado y confirmado funcionalmente por el operador; recompensa energía, no US/USDT.
- [ ] QA Adsun: inventario de datos, avisos/consentimiento, política y condiciones del proveedor.
- [ ] Moonetix: mantener deshabilitado hasta QA y aprobación expresa.
- [x] Deployment registrado READY en Vercel: https://impetu-us-game.vercel.app — deployment dpl_FaBiBmzDfzHkFq9VNBV7q8qanC7M — commit ae2092bc649bd3f66f2a8014106473d8f3e15ef2.
- [x] Pruebas funcionales del juego reportadas exitosas por el operador (confirmación del operador; no equivale a auditoría independiente).
- [ ] Confirmar monitoreo, alertas, backups y recuperación.
- [ ] Revisar aviso de protección contra contraseñas filtradas de Supabase Auth.

## Puertas legales y privacidad
- [x] Operador declara operar como persona natural.
- [x] Domicilio indicado: personal; identidad y dirección exacta excluidas de la versión pública por solicitud de anonimato.
- [x] Estado registral declarado: trámite todavía no iniciado.
- [x] Correo gaboantias82@gmail.com confirmado activo por el operador.
- [x] Edad mínima prevista: 18 años.
- [ ] Iniciar trámite de registro y confirmar requisitos.
- [ ] EN REVISIÓN LEGAL: todavía no se ha realizado una revisión por profesional.
- [ ] Determinar qué identidad/domicilio deben divulgarse por ley; mantener anonimato público solo en la medida permitida y no prometer anonimato absoluto.
- [ ] Aprobar lista concreta de países permitidos/restringidos; hasta entonces no anunciar disponibilidad mundial ni habilitar operaciones económicas por defecto.
- [ ] Revisar juegos, activos digitales, pagos, consumo, publicidad, privacidad, sanciones, AML y fiscalidad por territorio.
- [ ] EN REVISIÓN LEGAL: aprobar términos, privacidad y política de depósitos/retiros.
- [ ] EN REVISIÓN PRIVACIDAD: inspeccionar datos reales compartidos con Adsun y demás proveedores, retención y transferencias internacionales.

## Puertas de tesorería
- [ ] Confirmar liquidez suficiente para el periodo inicial y el volumen previsto.
- [ ] Verificar dirección BEP20 y contrato/token antes de abrir recepción.
- [ ] Periodo inicial de cinco días: empieza con la publicación oficial del lanzamiento.
- [ ] Después de los cinco días: objetivo de procesamiento de 1 a 3 días hábiles, por orden de recepción, sujeto a revisión, incidencias y tesorería.
- [x] Sin límite máximo fijo de retiro; cada operación queda sujeta a tesorería disponible y controles.
- [x] Si un error directamente atribuible a ÍMPETU impide completar una solicitud, se devolverá el 10 % de desbloqueo tras verificar la incidencia.
- [ ] Implementar/documentar método, destino, plazo y auditoría de esa devolución.
- [ ] Definir zona horaria y marca de tiempo del servidor para ordenar la cola.
- [ ] Probar flujos sin fondos reales; cualquier prueba con fondos reales requiere autorización expresa.

## Puertas de lanzamiento
- [x] Deployment de producción READY registrado.
- [x] Pruebas funcionales generales reportadas exitosas por el operador. [ ] Completar registro específico de dispositivos, redes lentas y evidencia de regresión.
- [x] Reglas e importes documentados y pruebas de cálculo históricas registradas. [ ] Revalidar visualmente en build candidata antes de activar fondos reales.
- [ ] EN REVISIÓN LEGAL: publicar documentos solo después de revisión y aprobación.
- [ ] Activar funciones económicas solo en países de la lista permitida y tras cerrar puertas legales y de tesorería.
- [ ] No desplegar cambios de esta rama a producción sin autorización expresa.

## Decisiones del operador incorporadas
- Domicilio personal; dirección privada, no incluida en documentos públicos provisionales.
- Registro todavía no iniciado.
- Países seleccionados donde sea legal; allowlist pendiente de revisión.
- Cinco días desde la publicación oficial del lanzamiento.
- Desbloqueo devuelto si el error fue de ÍMPETU, tras verificarlo.
- Objetivo de 1–3 días hábiles después del periodo inicial, sujeto a controles y tesorería.
- Sin límite máximo fijo, sujeto a tesorería.
- Correo activo: gaboantias82@gmail.com.
- Revisión legal pendiente; aún no realizada.

## Criterio de versión candidata
- La versión 0425 consolida las decisiones del operador y las reglas funcionales documentadas.
- El operador confirma que las pruebas realizadas han sido exitosas; esta confirmación se registra como aceptación del operador, sin inventar informes de QA independientes.
- Las cuestiones legales y de privacidad quedan explícitamente EN REVISIÓN y no se bloquea el avance del juego no financiero por esa sola razón.
- Las operaciones con dinero, depósitos y retiros permanecen sujetas a las puertas legales, de territorios y tesorería anteriores.

## Fuera de alcance
- Make permanece sin cambios.
- ÍMPETU AI y Membresías/VIP permanecen fuera del producto.
- Moonetix permanece deshabilitado hasta QA y aprobación.
- No añadir proveedores publicitarios sin revisión de privacidad y contrato.
- No tocar producción, Supabase ni desplegar por este checkpoint.