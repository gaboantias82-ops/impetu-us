# ÍMPETU US — Checkpoint 0428: base de producción y minimemoria

**Fecha de auditoría:** 2026-12-22  
**Tipo:** solo lectura sobre producción y servicios; nuevo documento de checkpoint en rama aislada.  
**Objetivo:** fijar la versión desplegada como referencia inmutable de trabajo y evitar regresiones, reinicios o preguntas repetidas.

## 1. Pilar de producción — NO REEMPLAZAR POR UNA RAMA EXPERIMENTAL

- Proyecto Vercel: `impetu-us-game`
- URL oficial: https://impetu-us-game.vercel.app
- Deployment de producción verificado: `dpl_PhvSb2vNZpzivDpZToDpDLuiTdYd`
- Estado del deployment: `READY`, target `production`, alias oficial asignado.
- URL interna del deployment: `impetu-us-game-16qchnluh-jesustime.vercel.app`
- Commit exacto desplegado: `659d65c24509ecce5483b183c31c47eb5673fac6`
- Rama de origen del deployment: `checkpoint/impetu-0391-moonetix-ui-disabled`
- Mensaje del commit: `ÍMPETU US 0425 — release candidate y revisión legal`.
- El commit 0425 añadió/modificó documentación; no introdujo cambios de frontend, Supabase ni Make.
- Este commit y deployment son el baseline de código/producción para futuras actualizaciones. Toda mejora debe partir de este SHA o de una rama descendiente explícita. Nunca sustituirlo por `main`, una rama lab/test/feature ni una preview sin comparar primero.
- Rama creada para conservar esta referencia y esta memoria: `checkpoint/impetu-0428-production-baseline`. Parte exactamente del SHA desplegado. Este checkpoint documental no se ha desplegado a producción.

## 2. Proyecto y servicios detectados

- GitHub: `gaboantias82-ops/impetu-us`.
- Vercel project ID: `prj_VHV88sZuCeBzu0kjzvg2Z2ml3mXh`.
- Supabase project: `tlcofwctbjyvjfxramun`, nombre `impetu-us`, región `us-east-1`, estado `ACTIVE_HEALTHY`.
- Bot oficial de Telegram: `@IMPETUDBOT`, https://t.me/IMPETUDBOT.
- Make: conservar como está; no modificar en esta fase.
- Última lectura de logs Vercel: no se devolvieron errores/fatales en la ventana de 50 minutos consultada. Esto no equivale a una prueba integral ni garantiza ausencia de fallos.

## 3. Estado de Supabase observado (solo metadatos)

- Las tablas públicas enumeradas por Supabase aparecen con RLS habilitado.
- Tablas principales detectadas: players, wallets, ledger_entries, game_states, missions, player_missions, player_market_listings, player_market_fees, player_referral_codes, player_referrals, player_alliances, player_alliance_members, deposit_requests, withdrawal_requests, energy_purchase_requests, treasury_config, admin_audit_logs, sponsor_providers/sponsor_campaigns/sponsor_conversions, cash_wallets/cash_ledger_entries/cash_payout_requests y tablas de Moonetix.
- Edge Functions activas observadas: telegram-register v9, energy-api v5, adsun-reward v1, moonetix-postback v2, treasury-diagnostics v7, moonetix-link v2, game-api v18, deposit-api v10.
- Migrations observadas hasta el 2026-12-21, incluyendo hardening de idempotencia/rate limiting, registro Telegram, trabajo/energía/mercado/imperio, depósitos BEP20, lifecycle de retiros, pipeline de compra de energía, Adsun Reward y pipeline Moonetix.
- Revisión de metadatos mostró `players` con 1 fila en ese momento. El usuario informó tres nuevos usuarios en el bot. No asumir que los tres ya están persistidos como jugadores en Supabase: verificar registro/alta con cuidado en una auditoría posterior, sin consultar ni exponer datos personales ni cambiar registros.
- La tabla `treasury_config` apareció con 0 filas en el resumen de tablas, mientras que una revisión previa de configuración había informado controles de recepción activos. Tratarlo como discrepancia de metadatos/configuración que requiere lectura de solo lectura posterior; no corregir ni escribir nada automáticamente.

## 4. Minimemoria funcional y decisiones aprobadas

### Juego y experiencia
- Juego individual con niveles, progreso y producción automática por hora; sin reinicio estacional de monedas.
- Nuevos jugadores comienzan con 500 US.
- Dirección visual aprobada: futurista/premium, púrpura y dorado, menos negro, animaciones e imágenes 3D de calidad sin sobrecargar la interfaz.
- Perfil: acceso desde icono superior derecho; no usar pestaña inferior de Perfil.
- Navegación inferior: Misiones retirada/oculta; Retiros en última posición. Mercado debe mantenerse accesible.
- Inicio: eliminar Recompensas y el texto “Tu camino comienza aquí”.
- Perfil: quitar “misiones reclamadas” y todo contenido de membresías/VIP.
- Trabajo: Desafío diario primero; minijuegos próximos a energía gratuita; insignias hacia la parte inferior/cerca del nivel principiante; actividades con minijuegos y modales amplios sin ser pantalla completa.
- Imperio: dirección actual aprobada; mantener aviso “próximamente” donde corresponda; futuras mejoras visuales/animaciones.
- Mercado: mercado progresivo con compra/venta/recompensas internas, rarezas y evolución; no introducir sala de subastas como idea aprobada.
- Retiros: pestaña visible/en seguimiento.
- No volver a añadir ÍMPETU AI: está cancelada salvo nueva petición expresa.
- El usuario pidió no enviar imágenes al chat salvo que sean necesarias o solicitadas; preferencia por integrar recursos visuales directamente en el juego.

### Economía y pagos — no cambiar sin autorización expresa
- Conversión de referencia: 1.000 US = 1 USDT.
- Retiro mínimo: 10 USDT brutos.
- Mantenimiento: 20% del bruto; neto previsto 80%.
- Desbloqueo: 10% del bruto, transferencia separada; no descontarlo de nuevo del saldo ni del neto.
- Ejemplo vigente: 10 USDT bruto → 2 USDT mantenimiento → 8 USDT neto; además 1 USDT de desbloqueo transferido aparte.
- Red vigente: BEP20 exclusivamente; TRC20 fue retirado.
- Depósitos verificados y acreditados manualmente; pagos/retiros manuales por el operador, no automáticos.
- Compras de energía: referencia 1 USDT = 100 puntos.
- Adsun Reward: recompensa energía validada, no US/USDT; el usuario confirmó la integración funcional.
- Moonetix: mantener deshabilitado en la UI hasta completar QA y recibir aprobación expresa.
- No modificar saldos, ledger, retiros, tesorería, límites, tarifas, conversiones, contratos, secretos ni controles sin instrucción expresa.

### Infraestructura y operación
- No modificar Supabase, Make, backend, funciones Edge ni tesorería sin autorización expresa.
- No realizar deploy, promoción, rollback, migraciones ni cambios de configuración como parte de una auditoría.
- No afirmar QA integral si solo se ha revisado metadata/logs; distinguir pruebas reportadas por el usuario de pruebas independientes.
- Mantener la continuidad sobre la versión de producción fijada en la sección 1.

## 5. Historial de mejoras consolidado

- Estabilidad y navegación de Telegram WebView: correcciones previas de scroll, navegación, renderizado diferido de Imperio y estabilidad.
- Base Supabase: registro de Telegram, wallets/ledger y estado de juego persistente; trabajo, mercado, energía e Imperio con operaciones de servidor.
- Seguridad operativa: RLS, rate limiting, idempotencia de acciones y control de reintentos; revisar siempre antes de ampliar.
- Mercado: evolución de artículos, listados y sistema de rarezas; subastas programadas fueron deshabilitadas posteriormente.
- Imperio: consumo/regeneración de energía y controles de activación.
- Tesorería: depósitos verificados, ciclo de retiros, control BEP20, registro/auditoría de recepción y corrección del cálculo neto.
- Adsun Reward integrado; usuario confirmó funcionamiento de la integración.
- Moonetix integrado a nivel de backend, pero acceso/UI permanece deshabilitado mientras espera QA.
- Ajustes de UI de Inicio, Trabajo, Perfil, Mercado y Retiros documentados en decisiones anteriores; preservar y no revertir.

## 6. Estado de lanzamiento y asuntos abiertos

- Checkpoint documental 0425: release candidate; los documentos legales siguen en revisión, no son aprobación legal.
- Países permitidos/restringidos: lista concreta pendiente.
- Revisión legal, privacidad, divulgaciones del operador, procesos de reembolso del desbloqueo, tesorería/liquidez y monitoreo/backups: pendientes según el checkpoint 0425.
- Mantener las puertas de control para dinero real. No presentar un deployment READY como certificación legal ni como garantía de liquidez.

## 7. Protocolo obligatorio para futuras actualizaciones

1. Leer primero este checkpoint y los documentos vigentes del repositorio.
2. Confirmar el deployment de producción y su SHA antes de tocar código.
3. Crear una rama de trabajo descendiente del baseline; no trabajar directamente sobre producción.
4. Hacer cambios pequeños, identificados con nuevo checkpoint/versionado.
5. Comparar el diff contra el baseline y verificar que no se reintroducen funciones eliminadas ni se alteran decisiones económicas.
6. Probar preview/QA antes de solicitar despliegue.
7. Desplegar a producción solo con autorización expresa y después de verificar commit, proyecto y destino.
8. Tras el despliegue, registrar deployment ID, SHA, estado, cambios y pruebas en un nuevo checkpoint.
9. No volver a preguntar decisiones ya documentadas aquí; preguntar solo si surge una decisión nueva o una contradicción real.
10. Si una fuente contradice este documento, detener el cambio y señalar la discrepancia antes de modificar nada.

**Regla maestra:** producción 0425 (deployment `dpl_PhvSb2vNZpzivDpZToDpDLuiTdYd`, SHA `659d65c24509ecce5483b183c31c47eb5673fac6`) es la base de continuidad. No reiniciar el proyecto ni reconstruir desde cero.
