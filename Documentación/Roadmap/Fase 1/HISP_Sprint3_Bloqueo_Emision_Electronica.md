# Sprint 3 — Bloqueo documentado de emisión electrónica productiva

**Organización:** COTAS PERÚ S.A.C.  
**Fecha:** 2026-12-14  
**Estado:** Funcionalidad productiva deshabilitada de forma explícita

## Decisión

La emisión electrónica tributaria **no se libera en producción** hasta confirmar:

1. Soporte del proveedor para el tipo documental específico requerido (telecomunicaciones / empresas del grupo).
2. Ambientes, series, IGV, detracción y notas de crédito/débito aplicables.
3. Credenciales de prueba por canal seguro.
4. Evidencia de pruebas de aceptación/rechazo/reintento sin duplicados.
5. Aprobación tributaria y de negocio.

## Comportamiento actual del sistema

- Recibos internos domésticos e invoices comerciales **sí** se emiten como documentos no tributarios.
- Cada emisión crea obligación de cobranza en estado `PENDING` **sin** registrar pago.
- El endpoint `/api/v1/billing/electronic-status` reporta el bloqueo.
- Intentar `ELECTRONIC_INVOICE` responde `409 ELECTRONIC_DISABLED`.
- Credenciales SOL/certificado existentes en empresa no se usan para emisión automática en este alcance.

## Qué falta para habilitar

- Confirmación escrita/técnica del proveedor.
- Adaptador de integración con idempotencia y consulta de estado.
- UAT tributaria.
- Cambio controlado de `billingEnvironment` a PRODUCTION solo con permiso `billing.environment.manage` y secretos presentes.
