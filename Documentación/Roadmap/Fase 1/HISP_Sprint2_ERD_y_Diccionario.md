# Sprint 2 — ERD lógico y diccionario de datos

**Organización:** COTAS PERÚ S.A.C.  
**Estado:** Entregable de cierre técnico alineado a `schema.prisma`  
**Fecha:** 2026-12-14

## Diagrama entidad-relación (lógico)

```text
Company 1──* Customer 1──* CustomerContact
                │
                └──* CustomerService *──? ServicePlan *──? ServiceType
                         │
                         ├──* ServiceChange
                         ├──* ContractServiceLink *── ServiceContract *──* ContractStageEntry
                         │                              │
                         │                              └──* ContractModification
                         └──* WorkOrder 1──* WorkTask 1──* TaskAssignment *── Employee
                                              │
                                              ├──* TaskStatusHistory
                                              ├──* TaskEvidence
                                              └──* ConformityAct 1──* ActSignature

Company 1──* Supplier 1──* SupplierService / NodeRental / SupplierContact / SupplierBankAccount
Company 1──* CommercialAgreement ?── Customer (customer_kind = AGREEMENT)
```

## Diccionario — entidades Sprint 2

| Entidad | Tabla | Responsabilidad |
|---|---|---|
| Customer | customers | Ficha doméstica/corporativa; `customer_kind` STANDARD\|AGREEMENT |
| CustomerContact | customer_contacts | Contactos del cliente |
| CustomerService | customer_services | Servicio contratado (no es el plan catálogo) |
| ServiceChange | service_changes | Historial comercial del servicio |
| Supplier | suppliers | Ficha proveedor |
| SupplierService | supplier_services | Servicios contratados a proveedor |
| NodeRental | node_rentals | Alquiler de nodos |
| SupplierContact | supplier_contacts | Contactos escalonados |
| SupplierBankAccount | supplier_bank_accounts | Cuentas cifradas (last4 en UI) |

## Diccionario — módulos extendidos (cierre + extras)

| Entidad | Tabla | Notas |
|---|---|---|
| ServiceType | service_types | Catálogo administrable; sin seed inventado |
| ServicePlan | service_plans | Oferta reutilizable |
| CommercialAgreement | commercial_agreements | Convenio; marca cliente AGREEMENT |
| ServiceContract | service_contracts | Contrato estructurado sin archivos |
| ContractStageEntry | contract_stage_entries | Etapas variables |
| ContractModification | contract_modifications | Historial contractual |
| WorkOrder / WorkTask | work_orders / work_tasks | Operación técnica |
| TaskAssignment | task_assignments | Individual/grupal |
| ReportExport | report_exports | Metadatos de exportación auditada |

## Pendientes de negocio (§17 Sprint 2) — no cerrados como regla

- Catálogos oficiales de zona/distrito/planes/tipos de convenio.
- Regla exacta de unicidad multiempresa del cliente.
- Fórmulas definitivas de rendimiento y plantillas Word.
- Tipo de cambio SUNAT (compra/venta, frecuencia, contingencia).
- Precedencia de conflictos offline y retención GPS.
