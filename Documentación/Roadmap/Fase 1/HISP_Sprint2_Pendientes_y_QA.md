# Sprint 2 — Pendientes aceptados y evidencia QA

**Fecha:** 2026-12-14  
**Estado:** Cierre técnico con pendientes de negocio documentados (no inventados).

## Evidencia automatizada

- `backend/test/unit/sprint2-rules.spec.ts` — identidad clientes, cambios de servicio, ocultamiento de equipos.
- `backend/test/unit/operations-multicompany.spec.ts` — aislamiento de empresa, modalidades, tipos de trabajo, filtro consolidado de reportes.
- Compilación backend (`tsc`) y frontend (`vite build`) OK en esta fecha.

## Criterios Sprint 2 — resultado

| Área | Resultado |
|---|---|
| Clientes domésticos/corporativos | Cumple |
| Servicios asociados (alta/edición/historial/campos) | Cumple |
| Proveedores + servicios + nodos | Cumple |
| Multiempresa + permisos + auditoría | Cumple |
| ERD + diccionario | Entregado en `HISP_Sprint2_ERD_y_Diccionario.md` |
| Pruebas integración E2E autenticadas | Parcial (OTP bloquea QA browser; unitarias de reglas/autorización presentes) |

## Pendientes de negocio (no bloquean estructura)

Ver §17 del informe Sprint 2 y §9 del informe de módulos. Destacados:

1. Catálogos oficiales de tipos de servicio/convenio/etapas.
2. Plantillas Word/PDF corporativas.
3. SUNAT tipo de cambio (compra/venta, frecuencia, contingencia).
4. GPS: días laborables, intervalo, retención, excepciones fuera de 08:00–18:15.
5. Precedencia offline “prevalece” (origen no definido).
6. Fórmulas definitivas de rendimiento.

## Fuera de Fase 1 / fuera de Sprint 2

- Repositorio documental de contratos.
- Facturación y cobranza (Sprint 3).
- App móvil completa (GPS en vivo, firma, sync) — modelo y permisos preparados; captura móvil pendiente de app.
