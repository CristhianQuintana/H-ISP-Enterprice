# H-ISP — Evolución de la base de datos

## Versión 2.0 — Modelo implementado al 26/12/2026

**Organización:** COTAS PERÚ S.A.C.  
**Plataforma web:** Corporación ISONET  
**Motor:** PostgreSQL  
**ORM:** Prisma

## 1. Propósito y fuentes

Este documento explica cómo evolucionó la base de datos de H-ISP desde la primera migración, el 10/12/2026, hasta la última migración aplicada, el 26/12/2026. La primera implementación física solo cubría empresas, identidad, seguridad y auditoría. Cada mejora funcional se incorporó después mediante migraciones sucesivas.

Fuentes utilizadas:

- Las 43 migraciones de `backend/prisma/migrations/`.
- El esquema actual `backend/prisma/schema.prisma`.
- El catálogo de la base de datos local `hisp`, consultado en modo de solo lectura el 26/12/2026.
- El [diseño preliminar V1](HISP_Diseno_Preliminar_Base_de_Datos_V1.md), que se conserva como referencia histórica.

El detalle de columnas, claves e índices de todas las tablas vigentes está en el [diccionario de datos V2](HISP_Diccionario_Base_de_Datos_V2.md).

## 2. Resumen del cambio

| Concepto | Cantidad |
|---|---:|
| Tablas de aplicación creadas por la primera migración | 14 |
| Migraciones registradas y aplicadas correctamente | 43 |
| Tablas creadas a lo largo de toda la historia | 115 |
| Tablas eliminadas (módulo Reportes) | 4 |
| Tablas de aplicación vigentes | 111 |
| Modelos vigentes en Prisma | 111 |
| Columnas vigentes | 1488 |
| Columnas agregadas a tablas ya existentes | 200 |
| Claves foráneas vigentes | 229 |
| Tablas vigentes con columna `company_id` | 51 |

Los conteos excluyen `_prisma_migrations`, la tabla interna con la que Prisma registra las migraciones aplicadas.

Hay que distinguir dos puntos de partida. El diseño preliminar V1, del 04/12/2026, era una propuesta lógica amplia para todos los procesos. La primera migración física, del 10/12/2026, implementó únicamente los fundamentos de la plataforma. Por eso, la evolución física parte de 14 tablas, mientras que la comparación con la propuesta inicial se presenta por separado en la sección 6.

## 3. Etapas de evolución

| Etapa | Migraciones | Contenido | Tablas al finalizar |
|---|---|---|---:|
| 1. Fundamentos de la plataforma | 1–3 | Se creó el núcleo multiempresa y se completaron las sesiones, la verificación de acceso y la activación de cuentas. | 16 |
| 2. Empresas, personal y primeros módulos operativos | 4–11 | Se incorporaron personal, perfiles tributarios, clientes, proveedores y almacén. Luego se ampliaron los registros con datos más detallados. | 40 |
| 3. Contratos, operación técnica, facturación y cobranza | 12–15 | Se agregaron planes, contratos, órdenes de trabajo, tareas, facturación y cobranza. | 64 |
| 4. Flujos contractuales, seguimiento, red y actividades | 16–28 | Se incorporaron flujos contractuales configurables, seguimiento técnico, directorio de nodos, centro de actividad, acceso móvil y comprobantes recibidos. En esta etapa también se creó el módulo Reportes. | 92 |
| 5. Ampliaciones de los módulos existentes | 29–40 | Se agregaron borradores, equipos por servicio, recordatorios, procesos precontractuales, pagos de personal, documentos de almacén, adjuntos de facturación y un registro de pagos más completo. | 114 |
| 6. Retiro del módulo Reportes | 41 | Se eliminaron exclusivamente las tablas y los permisos de Reportes. | 110 |
| 7. Catálogo de áreas y registro personalizado de usuarios | 42–43 | Se registró el catálogo de áreas de personal y se agregaron permisos personalizados y alcance por empresa para usuarios nuevos. | 111 |

## 4. Cronología de migraciones

La fecha de aplicación corresponde a la hora de Perú registrada en `_prisma_migrations`. El número de cada migración permite identificar el origen de una tabla en el diccionario.

| N.º | Migración | Aplicada | Tablas creadas | Tablas eliminadas | Columnas agregadas | Total de tablas |
|---:|---|---|---:|---:|---:|---:|
| 1 | [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql) | 10/12/2026 | 14 | 0 | 0 | 14 |
| 2 | [20261210210000_session_context_and_challenge](../../../backend/prisma/migrations/20261210210000_session_context_and_challenge/migration.sql) | 10/12/2026 | 0 | 0 | 4 | 14 |
| 3 | [20261211140000_account_activation_and_session_policy](../../../backend/prisma/migrations/20261211140000_account_activation_and_session_policy/migration.sql) | 11/12/2026 | 2 | 0 | 2 | 16 |
| 4 | [20261211180000_employees](../../../backend/prisma/migrations/20261211180000_employees/migration.sql) | 11/12/2026 | 1 | 0 | 0 | 17 |
| 5 | [20261211210000_company_profile_and_employee_pay](../../../backend/prisma/migrations/20261211210000_company_profile_and_employee_pay/migration.sql) | 11/12/2026 | 1 | 0 | 17 | 18 |
| 6 | [20261211220000_company_taxpayer_profile](../../../backend/prisma/migrations/20261211220000_company_taxpayer_profile/migration.sql) | 11/12/2026 | 0 | 0 | 5 | 18 |
| 7 | [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql) | 11/12/2026 | 14 | 0 | 0 | 32 |
| 8 | [20261212170000_company_areas_and_work_schedules](../../../backend/prisma/migrations/20261212170000_company_areas_and_work_schedules/migration.sql) | 12/12/2026 | 4 | 0 | 1 | 36 |
| 9 | [20261212190000_suppliers_devices_and_grants](../../../backend/prisma/migrations/20261212190000_suppliers_devices_and_grants/migration.sql) | 12/12/2026 | 4 | 0 | 23 | 40 |
| 10 | [20261213023000_customer_registration_profile](../../../backend/prisma/migrations/20261213023000_customer_registration_profile/migration.sql) | 12/12/2026 | 0 | 0 | 13 | 40 |
| 11 | [20261213220000_user_profile_photo](../../../backend/prisma/migrations/20261213220000_user_profile_photo/migration.sql) | 13/12/2026 | 0 | 0 | 5 | 40 |
| 12 | [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql) | 14/12/2026 | 15 | 0 | 2 | 55 |
| 13 | [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql) | 14/12/2026 | 8 | 0 | 0 | 63 |
| 14 | [20261214180000_customer_service_ops_fields](../../../backend/prisma/migrations/20261214180000_customer_service_ops_fields/migration.sql) | 16/12/2026 | 0 | 0 | 5 | 63 |
| 15 | [20261214210000_company_service_records](../../../backend/prisma/migrations/20261214210000_company_service_records/migration.sql) | 16/12/2026 | 1 | 0 | 0 | 64 |
| 16 | [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql) | 16/12/2026 | 5 | 0 | 0 | 69 |
| 17 | [20261215200000_contract_flow_instances](../../../backend/prisma/migrations/20261215200000_contract_flow_instances/migration.sql) | 16/12/2026 | 3 | 0 | 0 | 72 |
| 18 | [20261216120000_work_tasks_summary_and_registration](../../../backend/prisma/migrations/20261216120000_work_tasks_summary_and_registration/migration.sql) | 16/12/2026 | 2 | 0 | 9 | 74 |
| 19 | [20261216180000_technical_follow_up](../../../backend/prisma/migrations/20261216180000_technical_follow_up/migration.sql) | 16/12/2026 | 2 | 0 | 4 | 76 |
| 20 | [20261216220000_suppliers_module_fields](../../../backend/prisma/migrations/20261216220000_suppliers_module_fields/migration.sql) | 16/12/2026 | 0 | 0 | 20 | 76 |
| 21 | [20261217120000_network_nodes](../../../backend/prisma/migrations/20261217120000_network_nodes/migration.sql) | 17/12/2026 | 1 | 0 | 0 | 77 |
| 22 | [20261217180000_network_nodes_directory](../../../backend/prisma/migrations/20261217180000_network_nodes_directory/migration.sql) | 17/12/2026 | 2 | 0 | 26 | 79 |
| 23 | [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql) | 17/12/2026 | 6 | 0 | 0 | 85 |
| 24 | [20261217193000_reports_module](../../../backend/prisma/migrations/20261217193000_reports_module/migration.sql) | 17/12/2026 | 3 | 0 | 0 | 88 |
| 25 | [20261217200000_notifications_manage_permission](../../../backend/prisma/migrations/20261217200000_notifications_manage_permission/migration.sql) | 17/12/2026 | 0 | 0 | 0 | 88 |
| 26 | [20261217213000_user_notifications](../../../backend/prisma/migrations/20261217213000_user_notifications/migration.sql) | 17/12/2026 | 1 | 0 | 0 | 89 |
| 27 | [20261218150000_mobile_app_access](../../../backend/prisma/migrations/20261218150000_mobile_app_access/migration.sql) | 18/12/2026 | 1 | 0 | 0 | 90 |
| 28 | [20261218160000_billing_boletas](../../../backend/prisma/migrations/20261218160000_billing_boletas/migration.sql) | 18/12/2026 | 2 | 0 | 16 | 92 |
| 29 | [20261219170000_customer_ops_and_form_drafts](../../../backend/prisma/migrations/20261219170000_customer_ops_and_form_drafts/migration.sql) | 19/12/2026 | 1 | 0 | 3 | 93 |
| 30 | [20261219180000_company_service_record_provider_modes](../../../backend/prisma/migrations/20261219180000_company_service_record_provider_modes/migration.sql) | 19/12/2026 | 0 | 0 | 7 | 93 |
| 31 | [20261222110000_customer_service_equipment](../../../backend/prisma/migrations/20261222110000_customer_service_equipment/migration.sql) | 22/12/2026 | 1 | 0 | 3 | 94 |
| 32 | [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql) | 22/12/2026 | 5 | 0 | 0 | 99 |
| 33 | [20261222153000_reminder_moment_history](../../../backend/prisma/migrations/20261222153000_reminder_moment_history/migration.sql) | 22/12/2026 | 0 | 0 | 0 | 99 |
| 34 | [20261222160000_catalog_services](../../../backend/prisma/migrations/20261222160000_catalog_services/migration.sql) | 22/12/2026 | 0 | 0 | 10 | 99 |
| 35 | [20261222170000_contract_files_and_processes](../../../backend/prisma/migrations/20261222170000_contract_files_and_processes/migration.sql) | 22/12/2026 | 3 | 0 | 1 | 102 |
| 36 | [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql) | 22/12/2026 | 5 | 0 | 1 | 107 |
| 37 | [20261222190000_employee_marker_color](../../../backend/prisma/migrations/20261222190000_employee_marker_color/migration.sql) | 22/12/2026 | 0 | 0 | 1 | 107 |
| 38 | [20261223120000_warehouse_movements](../../../backend/prisma/migrations/20261223120000_warehouse_movements/migration.sql) | 23/12/2026 | 3 | 0 | 2 | 110 |
| 39 | [20261224100000_billing_internal_vouchers](../../../backend/prisma/migrations/20261224100000_billing_internal_vouchers/migration.sql) | 24/12/2026 | 1 | 0 | 7 | 111 |
| 40 | [20261224130000_collection_payment_registration](../../../backend/prisma/migrations/20261224130000_collection_payment_registration/migration.sql) | 24/12/2026 | 3 | 0 | 11 | 114 |
| 41 | [20261225173000_remove_reports_module](../../../backend/prisma/migrations/20261225173000_remove_reports_module/migration.sql) | 25/12/2026 | 0 | 4 | 0 | 110 |
| 42 | [20261226150000_personnel_area_catalog](../../../backend/prisma/migrations/20261226150000_personnel_area_catalog/migration.sql) | 26/12/2026 | 0 | 0 | 0 | 110 |
| 43 | [20261226151000_user_registration_permissions](../../../backend/prisma/migrations/20261226151000_user_registration_permissions/migration.sql) | 26/12/2026 | 1 | 0 | 2 | 111 |

### 4.1 Detalle de cada migración

#### 1. 20261210120000_init_identity

**Módulo:** Empresas, identidad y seguridad. **Aplicada:** 10/12/2026.

Creó la base multiempresa: empresas, usuarios, membresías, roles, permisos, sesiones, códigos de verificación, auditoría y eventos pendientes de publicación. La auditoría quedó protegida contra modificaciones y borrados.

- **Tablas creadas:** `companies`, `company_settings`, `users`, `user_company_memberships`, `roles`, `user_role_assignments`, `modules`, `permissions`, `role_permissions`, `user_data_scopes`, `user_sessions`, `user_verification_codes`, `audit_logs`, `outbox_events`.

#### 2. 20261210210000_session_context_and_challenge

**Módulo:** Identidad y seguridad. **Aplicada:** 10/12/2026.

Agregó a la sesión la empresa activa y el hash del token CSRF. Los códigos de verificación incorporaron un identificador de desafío y una fecha de invalidación.

- **Columnas agregadas a `user_sessions`:** `active_company_id`, `csrf_token_hash`.
- **Columnas agregadas a `user_verification_codes`:** `challenge_id`, `invalidated_at`.

#### 3. 20261211140000_account_activation_and_session_policy

**Módulo:** Identidad y seguridad. **Aplicada:** 11/12/2026.

Incorporó invitaciones de un solo uso, parámetros de plataforma y estado de activación de cuentas. Los usuarios existentes recibieron su estado a partir de `is_active`.

- **Tablas creadas:** `user_invitations`, `platform_settings`.
- **Columnas agregadas a `users`:** `account_status`, `activated_at`.

#### 4. 20261211180000_employees

**Módulo:** Personal. **Aplicada:** 11/12/2026.

Creó la ficha de trabajadores, separada de las cuentas de usuario, de modo que un empleado pueda existir sin acceso al sistema.

- **Tablas creadas:** `employees`.

#### 5. 20261211210000_company_profile_and_employee_pay

**Módulo:** Empresas y personal. **Aplicada:** 11/12/2026.

Amplió el perfil empresarial con ubicación, datos tributarios, ambiente de facturación y logotipo. Agregó horarios y remuneración del personal y una tabla de credenciales tributarias cifradas.

- **Tablas creadas:** `company_tax_credentials`.
- **Columnas agregadas a `companies`:** `ubigeo`, `location_department`, `location_province`, `location_district`, `taxpayer_status`, `taxpayer_condition`, `billing_environment`, `logo_path`, `logo_file_name`, `logo_mime_type`, `logo_size_bytes`, `logo_updated_at`.
- **Columnas agregadas a `employees`:** `work_start_time`, `work_end_time`, `night_shift`, `salary_amount`, `salary_currency`.

#### 6. 20261211220000_company_taxpayer_profile

**Módulo:** Empresas. **Aplicada:** 11/12/2026.

Completó el perfil tributario con el tipo de contribuyente y las condiciones de retención, percepción, percepción de combustible y buen contribuyente.

- **Columnas agregadas a `companies`:** `taxpayer_type`, `retention_agent`, `perception_agent`, `fuel_perception_agent`, `good_taxpayer`.

#### 7. 20261211230000_sprint2_customers_suppliers_warehouse

**Módulo:** Clientes, proveedores y almacén. **Aplicada:** 11/12/2026.

Incorporó los primeros módulos comerciales y logísticos: clientes, contactos, servicios, proveedores, alquiler de nodos, catálogo de productos, almacenes y movimientos de inventario. Cargó seis unidades de medida.

- **Tablas creadas:** `customers`, `customer_contacts`, `customer_services`, `service_changes`, `suppliers`, `supplier_services`, `supplier_service_changes`, `node_rentals`, `product_categories`, `brands`, `units_of_measure`, `warehouses`, `products`, `inventory_movements`.

#### 8. 20261212170000_company_areas_and_work_schedules

**Módulo:** Personal. **Aplicada:** 12/12/2026.

Normalizó áreas y horarios laborales en áreas, horarios, días y turnos, y vinculó a cada empleado con un área.

- **Tablas creadas:** `company_areas`, `employee_work_schedules`, `employee_work_schedule_days`, `employee_work_schedule_shifts`.
- **Columnas agregadas a `employees`:** `area_id`.

#### 9. 20261212190000_suppliers_devices_and_grants

**Módulo:** Proveedores, clientes, seguridad y móvil. **Aplicada:** 12/12/2026.

Agregó contactos y cuentas bancarias de proveedores, datos técnicos de sus servicios, fotografía de la vivienda del cliente, permisos directos por usuario y dispositivos móviles enrolados.

- **Tablas creadas:** `supplier_contacts`, `supplier_bank_accounts`, `user_permission_grants`, `enrolled_devices`.
- **Columnas agregadas a `customers`:** `housing_image_path`, `housing_image_file_name`, `housing_image_mime_type`, `housing_image_size_bytes`, `housing_image_updated_at`.
- **Columnas agregadas a `suppliers`:** `trade_name`.
- **Columnas agregadas a `supplier_services`:** `service_type`, `capacity`, `contract_number`, `contract_date`, `installation_amount`, `installation_currency`, `client_label`, `service_address`, `assigned_cidr`, `lan_address`, `gateway`, `dns_primary`, `dns_secondary`, `address_pool`, `vlan`, `service_identifier`, `technical_notes`.

#### 10. 20261213023000_customer_registration_profile

**Módulo:** Clientes. **Aplicada:** 12/12/2026.

Amplió el registro de clientes con nombres separados, datos personales, información tributaria, representante legal, teléfono alternativo y referencias de dirección.

- **Columnas agregadas a `customers`:** `given_names`, `paternal_surname`, `maternal_surname`, `birth_date`, `sex`, `trade_name`, `sunat_condition`, `sunat_status`, `legal_representative_name`, `legal_representative_document`, `alternate_phone`, `billing_reference`, `installation_reference`.

#### 11. 20261213220000_user_profile_photo

**Módulo:** Identidad y seguridad. **Aplicada:** 13/12/2026.

Agregó la referencia y los metadatos de la fotografía de perfil del usuario.

- **Columnas agregadas a `users`:** `photo_path`, `photo_file_name`, `photo_mime_type`, `photo_size_bytes`, `photo_updated_at`.

#### 12. 20261214120000_sprint2_close_and_ops_modules

**Módulo:** Contratos, operaciones y reportes. **Aplicada:** 14/12/2026.

Creó tipos de servicio, planes, convenios, contratos, órdenes de trabajo, tareas, evidencias, actas y firmas. También creó `report_exports`, retirada el 25/12/2026.

- **Tablas creadas:** `service_types`, `service_plans`, `commercial_agreements`, `service_contracts`, `contract_stage_entries`, `contract_modifications`, `contract_service_links`, `work_orders`, `work_tasks`, `task_assignments`, `task_status_history`, `task_evidences`, `conformity_acts`, `act_signatures`, `report_exports`.
- **Columnas agregadas a `customers`:** `customer_kind`.
- **Columnas agregadas a `customer_services`:** `plan_id`.

#### 13. 20261214150000_sprint3_billing_collections

**Módulo:** Facturación y cobranza. **Aplicada:** 14/12/2026.

Creó series documentales, conceptos y precios de facturación, documentos y sus líneas, obligaciones de cobranza, pagos y rendiciones de efectivo.

- **Tablas creadas:** `document_series`, `billing_concepts`, `billing_concept_prices`, `billing_documents`, `billing_document_lines`, `collection_obligations`, `collection_payments`, `cash_handovers`.

#### 14. 20261214180000_customer_service_ops_fields

**Módulo:** Clientes. **Aplicada:** 16/12/2026.

Agregó al servicio del cliente el técnico, notas de IPTV, estado de recojo de equipos y duración de la vigencia.

- **Columnas agregadas a `customer_services`:** `technician_name`, `iptv_note`, `equipment_pickup_status`, `validity_amount`, `validity_unit`.

#### 15. 20261214210000_company_service_records

**Módulo:** Proveedores. **Aplicada:** 16/12/2026.

Creó un registro administrativo de servicios contratados por la empresa, distinto del catálogo comercial y de los servicios de proveedores.

- **Tablas creadas:** `company_service_records`.

#### 16. 20261215180000_commercial_contracts_flow_templates

**Módulo:** Contratos. **Aplicada:** 16/12/2026.

Incorporó plantillas de flujo contractual versionadas, sus etapas y bloques, y el registro de contratos comerciales, adendas y órdenes de servicio.

- **Tablas creadas:** `flow_templates`, `flow_template_versions`, `flow_stages`, `flow_stage_blocks`, `commercial_contracts`.

#### 17. 20261215200000_contract_flow_instances

**Módulo:** Contratos. **Aplicada:** 16/12/2026.

Agregó las instancias de ejecución de los flujos contractuales, con seguimiento por etapa e historial de eventos.

- **Tablas creadas:** `contract_flow_instances`, `contract_flow_stages`, `contract_flow_events`.

#### 18. 20261216120000_work_tasks_summary_and_registration

**Módulo:** Tareas y órdenes de trabajo. **Aplicada:** 16/12/2026.

Permitió registrar tareas independientes de una orden de trabajo. Agregó código, cliente, tarea predecesora, tipo, prioridad, progreso, listas de verificación y requisitos de evidencia. Generó códigos para tareas existentes y normalizó estados.

- **Tablas creadas:** `task_checklist_items`, `task_evidence_requirements`.
- **Columnas agregadas a `work_tasks`:** `code`, `customer_id`, `predecessor_task_id`, `task_type`, `internal_notes`, `priority`, `progress`, `created_by_user_id`, `deleted_at`.
- **Cambios de definición en `work_tasks`:** `ALTER COLUMN code SET NOT NULL`; `ALTER COLUMN work_order_id DROP NOT NULL`; `ALTER COLUMN status SET DEFAULT 'PENDING'`; `ALTER COLUMN title TYPE VARCHAR(200)`.

#### 19. 20261216180000_technical_follow_up

**Módulo:** Seguimiento técnico. **Aplicada:** 16/12/2026.

Agregó comentarios de tareas, aprobación de actividades y reportes de ubicación de técnicos. Estos reportes de ubicación pertenecen al seguimiento técnico y siguen vigentes.

- **Tablas creadas:** `task_comments`, `technician_location_reports`.
- **Columnas agregadas a `work_tasks`:** `approval_status`, `approved_by_user_id`, `approved_at`, `approval_comment`.

#### 20. 20261216220000_suppliers_module_fields

**Módulo:** Proveedores. **Aplicada:** 16/12/2026.

Amplió la ficha de proveedores con datos de facturación, soporte y auditoría, y completó los datos de circuitos, contactos y cuentas bancarias.

- **Columnas agregadas a `suppliers`:** `person_type`, `country_code`, `status`, `billing_frequency`, `due_day`, `invoice_email`, `payment_reference`, `support_hours`, `support_procedure`, `created_by_user_id`, `updated_by_user_id`.
- **Columnas agregadas a `supplier_services`:** `subnet_mask`, `circuit_id`, `additional_identifier`, `billing_frequency`.
- **Columnas agregadas a `supplier_contacts`:** `role`, `is_primary`.
- **Columnas agregadas a `supplier_bank_accounts`:** `swift`, `payment_instructions`, `updated_at`.

#### 21. 20261217120000_network_nodes

**Módulo:** Infraestructura de red. **Aplicada:** 17/12/2026.

Creó la tabla de nodos de infraestructura de red.

- **Tablas creadas:** `network_nodes`.

#### 22. 20261217180000_network_nodes_directory

**Módulo:** Infraestructura de red. **Aplicada:** 17/12/2026.

Amplió la ficha del nodo con ubicación, datos del predio y del arrendador, condiciones económicas, fotografías, archivos multimedia e historial de estados.

- **Tablas creadas:** `network_node_media`, `network_node_status_history`.
- **Columnas agregadas a `network_nodes`:** `node_type`, `description`, `department`, `province`, `district`, `location_reference`, `location_updated_at`, `landlord_kind`, `customer_id`, `landlord_document_type`, `landlord_document_number`, `landlord_phone`, `landlord_email`, `property_condition`, `payment_modality`, `amount`, `currency`, `periodicity`, `covered_concepts`, `agreement_started_on`, `agreement_ended_on`, `agreement_notes`, `primary_photo_path`, `primary_photo_file_name`, `primary_photo_mime_type`, `primary_photo_size_bytes`.
- **Cambios de definición en `network_nodes`:** `ALTER COLUMN operational_status SET DEFAULT 'ACTIVE'`; `ALTER COLUMN operational_status SET NOT NULL`.

#### 23. 20261217190000_activity_center

**Módulo:** Centro de actividad. **Aplicada:** 17/12/2026.

Creó las actividades programadas, sus destinatarios, segmentos, canales, recordatorios y entregas de notificaciones.

- **Tablas creadas:** `activities`, `activity_recipients`, `activity_segments`, `activity_channels`, `activity_reminders`, `activity_notification_deliveries`.

#### 24. 20261217193000_reports_module

**Módulo:** Reportes (retirado). **Aplicada:** 17/12/2026.

Creó plantillas, ejecuciones y archivos del módulo Reportes. Las tres tablas fueron eliminadas el 25/12/2026.

- **Tablas creadas:** `report_templates`, `report_executions`, `report_files`.

#### 25. 20261217200000_notifications_manage_permission

**Módulo:** Centro de actividad. **Aplicada:** 17/12/2026.

Agregó el permiso `notifications.manage` y lo asignó a los roles de administrador general y administrador. No cambió la estructura de tablas.

#### 26. 20261217213000_user_notifications

**Módulo:** Centro de actividad. **Aplicada:** 17/12/2026.

Creó las notificaciones individuales de cada usuario.

- **Tablas creadas:** `user_notifications`.

#### 27. 20261218150000_mobile_app_access

**Módulo:** Aplicación móvil. **Aplicada:** 18/12/2026.

Creó la autorización administrativa de acceso a H-ISP App, separada del enrolamiento de dispositivos.

- **Tablas creadas:** `mobile_app_accesses`.

#### 28. 20261218160000_billing_boletas

**Módulo:** Facturación. **Aplicada:** 18/12/2026.

Agregó comprobantes recibidos de proveedores y sus líneas. Amplió los documentos emitidos con datos tributarios, forma de pago y copia de los datos del receptor.

- **Tablas creadas:** `received_billing_documents`, `received_billing_document_lines`.
- **Columnas agregadas a `billing_documents`:** `tax_exempt`, `tax_unaffected`, `operation_type`, `payment_form`, `payment_method`, `payment_term`, `payment_reference`, `party_document_type`, `party_document_number`, `party_name`, `party_email`, `party_phone`, `party_address`.
- **Columnas agregadas a `billing_document_lines`:** `unit_code`, `tax_affectation`, `tax_amount`.

#### 29. 20261219170000_customer_ops_and_form_drafts

**Módulo:** Clientes y plataforma. **Aplicada:** 19/12/2026.

Vinculó los servicios del cliente con empleados técnicos y nodos mediante claves foráneas, agregó la activación de IPTV y creó borradores de formularios por usuario.

- **Tablas creadas:** `user_form_drafts`.
- **Columnas agregadas a `customer_services`:** `technician_employee_id`, `node_id`, `iptv_enabled`.
- **Cambios de definición en `customer_services`:** `ALTER COLUMN iptv_note TYPE VARCHAR(500)`.

#### 30. 20261219180000_company_service_record_provider_modes

**Módulo:** Proveedores. **Aplicada:** 19/12/2026.

Permitió registrar servicios de proveedores externos no registrados. `supplier_id` pasó a ser opcional y los registros existentes se marcaron como `REGISTERED`.

- **Columnas agregadas a `company_service_records`:** `provider_type`, `external_document_type`, `external_document_number`, `external_provider_name`, `external_provider_status`, `external_lookup_source`, `external_lookup_at`.
- **Cambios de definición en `company_service_records`:** `ALTER COLUMN supplier_id DROP NOT NULL`.

#### 31. 20261222110000_customer_service_equipment

**Módulo:** Clientes y almacén. **Aplicada:** 22/12/2026.

Creó la asignación de equipos de inventario a servicios contratados y agregó controles de vigencia y de requerimiento de equipos.

- **Tablas creadas:** `customer_service_equipment`.
- **Columnas agregadas a `customer_services`:** `valid_until_manual`, `open_ended_validity`, `requires_equipment`.

#### 32. 20261222150000_customer_reminders

**Módulo:** Clientes. **Aplicada:** 22/12/2026.

Creó sesiones de WhatsApp, reglas de recordatorio, momentos de envío, destinatarios e historial de despachos, junto con los permisos de recordatorios.

- **Tablas creadas:** `whatsapp_sessions`, `customer_reminder_rules`, `customer_reminder_moments`, `customer_reminder_recipients`, `customer_reminder_dispatches`.

#### 33. 20261222153000_reminder_moment_history

**Módulo:** Clientes. **Aplicada:** 22/12/2026.

Conservó el historial de envíos cuando se edita o reemplaza un momento de una regla: `moment_id` pasó a ser opcional y la clave foránea usa `ON DELETE SET NULL`.

- **Cambios de definición en `customer_reminder_dispatches`:** `ALTER COLUMN moment_id DROP NOT NULL`.
- **Cambio de relación:** la clave foránea `customer_reminder_dispatches.moment_id` se recreó con `ON DELETE SET NULL`.

#### 34. 20261222160000_catalog_services

**Módulo:** Catálogo de servicios. **Aplicada:** 22/12/2026.

Agregó categorías a los tipos de servicio, y segmento, tecnología y periodo de facturación a los planes, con auditoría y borrado lógico.

- **Columnas agregadas a `service_types`:** `category`, `created_by_user_id`, `updated_by_user_id`, `deleted_at`.
- **Columnas agregadas a `service_plans`:** `segment`, `technology`, `billing_period`, `created_by_user_id`, `updated_by_user_id`, `deleted_at`.

#### 35. 20261222170000_contract_files_and_processes

**Módulo:** Contratos. **Aplicada:** 22/12/2026.

Agregó archivos de contratos comerciales, procesos precontractuales y sus responsables. Los flujos pueden vincularse a un contrato o a un proceso precontractual, y un contrato comercial puede existir sin plantilla de flujo.

- **Tablas creadas:** `commercial_contract_files`, `contractual_processes`, `contractual_process_owners`.
- **Columnas agregadas a `contract_flow_instances`:** `process_id`.
- **Cambios de definición en `commercial_contracts`:** `ALTER COLUMN flow_template_id DROP NOT NULL`.
- **Cambios de definición en `contract_flow_instances`:** `ALTER COLUMN contract_id DROP NOT NULL`.

#### 36. 20261222180000_personnel_payroll

**Módulo:** Personal. **Aplicada:** 22/12/2026.

Creó archivos de personal, liquidaciones de pago, conceptos de planilla y solicitudes de caja chica con su detalle. Agregó una dirección secundaria al empleado.

- **Tablas creadas:** `employee_files`, `payroll_settlements`, `payroll_concepts`, `cash_box_requests`, `cash_box_request_items`.
- **Columnas agregadas a `employees`:** `address_secondary`.

#### 37. 20261222190000_employee_marker_color

**Módulo:** Personal y seguimiento técnico. **Aplicada:** 22/12/2026.

Agregó un color identificador a cada empleado y asignó colores a los trabajadores existentes por empresa.

- **Columnas agregadas a `employees`:** `marker_color`.

#### 38. 20261223120000_warehouse_movements

**Módulo:** Almacén. **Aplicada:** 23/12/2026.

Separó los documentos de movimiento de almacén en cabecera, detalle y responsables. Vinculó el kardex existente con esos documentos y generó cabeceras y detalles para los movimientos anteriores.

- **Tablas creadas:** `warehouse_movements`, `warehouse_movement_items`, `warehouse_movement_responsibles`.
- **Columnas agregadas a `inventory_movements`:** `document_id`, `document_item_id`.

#### 39. 20261224100000_billing_internal_vouchers

**Módulo:** Facturación. **Aplicada:** 24/12/2026.

Agregó adjuntos de comprobantes, fecha de tipo de cambio, importes en soles y trazabilidad de cambios de estado. Amplió la longitud del código de unidad de las líneas.

- **Tablas creadas:** `billing_document_attachments`.
- **Columnas agregadas a `billing_documents`:** `exchange_rate_date`, `subtotal_pen`, `tax_amount_pen`, `total_pen`, `status_reason`, `status_changed_by_user_id`, `status_changed_at`.
- **Cambios de definición en `billing_document_lines`:** `ALTER COLUMN unit_code TYPE VARCHAR(40)`.
- **Cambios de definición en `received_billing_document_lines`:** `ALTER COLUMN unit_code TYPE VARCHAR(40)`.

#### 40. 20261224130000_collection_payment_registration

**Módulo:** Cobranza. **Aplicada:** 24/12/2026.

Agregó cuentas o cajas receptoras, tipos de cargos adicionales y detalle de cargos por pago. Amplió los pagos con cliente, fecha y hora, importe recibido, evidencia y estado, y completó los pagos anteriores desde sus obligaciones.

- **Tablas creadas:** `collection_receiving_accounts`, `collection_charge_types`, `collection_payment_charges`.
- **Columnas agregadas a `collection_payments`:** `customer_id`, `paid_at`, `amount_received`, `receiving_account_id`, `evidence_storage_key`, `evidence_file_name`, `evidence_mime_type`, `evidence_size_bytes`, `evidence_uploaded_at`, `status`, `updated_at`.

#### 41. 20261225173000_remove_reports_module

**Módulo:** Reportes (retirado). **Aplicada:** 25/12/2026.

Eliminó las cuatro tablas exclusivas de Reportes y los permisos `reports.view` y `reports.export`, incluidas sus asignaciones. Conservó los datos de los demás módulos y las ubicaciones de técnicos.

- **Tablas eliminadas:** `report_files`, `report_executions`, `report_templates`, `report_exports`.

#### 42. 20261226150000_personnel_area_catalog

**Módulo:** Personal. **Aplicada:** 26/12/2026.

Registró una sola vez por empresa las áreas ADMINISTRATIVA, GERENCIA y NOC en `company_areas`. Conservó los identificadores de las áreas existentes y sus vínculos con trabajadores y actividades. Agregó el trigger `companies_initialize_areas`, que registra el mismo catálogo cuando se crea una empresa.

#### 43. 20261226151000_user_registration_permissions

**Módulo:** Identidad y seguridad. **Aplicada:** 26/12/2026.

Agregó permisos personalizados por usuario, la modalidad de credenciales iniciales y una marca que limita las cuentas nuevas a sus empresas asignadas. Las empresas se siguen guardando en `user_company_memberships`. Las cuentas existentes conservaron su autorización anterior. En la base local se aplicó antes que la migración 42, que es independiente.

- **Tablas creadas:** `user_permission_overrides`.
- **Columnas agregadas a `users`:** `scoped_access`, `credential_mode`.

## 5. Evolución por módulo

### 5.1 Empresas, identidad y seguridad

Este dominio fue el punto de partida. Conserva su estructura central y se amplió con contexto de empresa en la sesión, activación de cuentas, fotografías, permisos directos, datos tributarios y borradores de formularios.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`companies`](HISP_Diccionario_Base_de_Datos_V2.md#companies) | Empresa del grupo que opera en la plataforma. | 1. `20261210120000_init_identity` | 28 |
| [`company_settings`](HISP_Diccionario_Base_de_Datos_V2.md#company_settings) | Configuración operativa de una empresa. No almacena secretos. | 1. `20261210120000_init_identity` | 7 |
| [`company_tax_credentials`](HISP_Diccionario_Base_de_Datos_V2.md#company_tax_credentials) | Credenciales tributarias de una empresa. Los secretos se guardan cifrados. | 5. `20261211210000_company_profile_and_employee_pay` | 10 |
| [`users`](HISP_Diccionario_Base_de_Datos_V2.md#users) | Identidad de una persona. El correo se guarda normalizado en minúsculas. | 1. `20261210120000_init_identity` | 19 |
| [`user_company_memberships`](HISP_Diccionario_Base_de_Datos_V2.md#user_company_memberships) | Vinculación de usuarios con las empresas a las que pertenecen. | 1. `20261210120000_init_identity` | 6 |
| [`roles`](HISP_Diccionario_Base_de_Datos_V2.md#roles) | Roles de acceso. | 1. `20261210120000_init_identity` | 6 |
| [`user_role_assignments`](HISP_Diccionario_Base_de_Datos_V2.md#user_role_assignments) | Asignación de roles a usuarios, con alcance global o por empresa. | 1. `20261210120000_init_identity` | 7 |
| [`modules`](HISP_Diccionario_Base_de_Datos_V2.md#modules) | Catálogo de módulos del sistema. | 1. `20261210120000_init_identity` | 6 |
| [`permissions`](HISP_Diccionario_Base_de_Datos_V2.md#permissions) | Catálogo de permisos por módulo. | 1. `20261210120000_init_identity` | 6 |
| [`role_permissions`](HISP_Diccionario_Base_de_Datos_V2.md#role_permissions) | Permisos concedidos o denegados a cada rol. | 1. `20261210120000_init_identity` | 3 |
| [`user_data_scopes`](HISP_Diccionario_Base_de_Datos_V2.md#user_data_scopes) | Alcance de datos permitido a un usuario por módulo. | 1. `20261210120000_init_identity` | 7 |
| [`user_permission_grants`](HISP_Diccionario_Base_de_Datos_V2.md#user_permission_grants) | Permisos concedidos directamente a un usuario. | 9. `20261212190000_suppliers_devices_and_grants` | 6 |
| [`user_permission_overrides`](HISP_Diccionario_Base_de_Datos_V2.md#user_permission_overrides) | Excepciones de permisos por usuario respecto de su rol base. | 43. `20261226151000_user_registration_permissions` | 5 |
| [`user_sessions`](HISP_Diccionario_Base_de_Datos_V2.md#user_sessions) | Sesiones autenticadas y contexto de empresa activa. | 1. `20261210120000_init_identity` | 11 |
| [`user_verification_codes`](HISP_Diccionario_Base_de_Datos_V2.md#user_verification_codes) | Códigos de verificación de acceso. | 1. `20261210120000_init_identity` | 10 |
| [`user_invitations`](HISP_Diccionario_Base_de_Datos_V2.md#user_invitations) | Invitación de un solo uso. Se guarda solo el hash del token. | 3. `20261211140000_account_activation_and_session_policy` | 7 |
| [`platform_settings`](HISP_Diccionario_Base_de_Datos_V2.md#platform_settings) | Parámetro de plataforma. El tiempo de inactividad no es un secreto. | 3. `20261211140000_account_activation_and_session_policy` | 5 |
| [`user_form_drafts`](HISP_Diccionario_Base_de_Datos_V2.md#user_form_drafts) | Borrador de formulario asociado al usuario autenticado. | 29. `20261219170000_customer_ops_and_form_drafts` | 8 |
| [`audit_logs`](HISP_Diccionario_Base_de_Datos_V2.md#audit_logs) | Registro de solo inserción. El trigger de la migración impide UPDATE y DELETE. | 1. `20261210120000_init_identity` | 12 |
| [`outbox_events`](HISP_Diccionario_Base_de_Datos_V2.md#outbox_events) | Eventos registrados para su publicación posterior. | 1. `20261210120000_init_identity` | 10 |

### 5.2 Personal y pagos de personal

El diseño preliminar no definía un dominio propio de personal. Se creó `employees` y después se agregaron áreas, horarios estructurados, archivos, liquidaciones y caja chica.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`employees`](HISP_Diccionario_Base_de_Datos_V2.md#employees) | Trabajador de una empresa. Puede existir sin cuenta de acceso. | 4. `20261211180000_employees` | 46 |
| [`company_areas`](HISP_Diccionario_Base_de_Datos_V2.md#company_areas) | Área de trabajo propia de una empresa. El nombre se normaliza para evitar duplicados. | 8. `20261212170000_company_areas_and_work_schedules` | 9 |
| [`employee_work_schedules`](HISP_Diccionario_Base_de_Datos_V2.md#employee_work_schedules) | Horario vigente de un trabajador. work_schedule de employees queda como texto legado. | 8. `20261212170000_company_areas_and_work_schedules` | 5 |
| [`employee_work_schedule_days`](HISP_Diccionario_Base_de_Datos_V2.md#employee_work_schedule_days) | Días que componen un horario laboral. | 8. `20261212170000_company_areas_and_work_schedules` | 6 |
| [`employee_work_schedule_shifts`](HISP_Diccionario_Base_de_Datos_V2.md#employee_work_schedule_shifts) | Turnos de cada día del horario laboral. | 8. `20261212170000_company_areas_and_work_schedules` | 5 |
| [`employee_files`](HISP_Diccionario_Base_de_Datos_V2.md#employee_files) | Archivo adjunto de la ficha de personal. Máximo cinco archivos vigentes por registro. | 36. `20261222180000_personnel_payroll` | 10 |
| [`payroll_settlements`](HISP_Diccionario_Base_de_Datos_V2.md#payroll_settlements) | Liquidación de pago de un trabajador en un periodo. | 36. `20261222180000_personnel_payroll` | 38 |
| [`payroll_concepts`](HISP_Diccionario_Base_de_Datos_V2.md#payroll_concepts) | Conceptos que componen una liquidación de personal. | 36. `20261222180000_personnel_payroll` | 10 |
| [`cash_box_requests`](HISP_Diccionario_Base_de_Datos_V2.md#cash_box_requests) | Solicitudes de caja chica. | 36. `20261222180000_personnel_payroll` | 12 |
| [`cash_box_request_items`](HISP_Diccionario_Base_de_Datos_V2.md#cash_box_request_items) | Detalle de una solicitud de caja chica. | 36. `20261222180000_personnel_payroll` | 9 |

### 5.3 Clientes, servicios y recordatorios

La ficha inicial del cliente se amplió con datos personales y tributarios. Los servicios pasaron de datos descriptivos a relaciones con planes, técnicos, nodos y equipos. Los recordatorios automáticos se incorporaron como un conjunto propio de tablas.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`customers`](HISP_Diccionario_Base_de_Datos_V2.md#customers) | Cliente doméstico o corporativo de una empresa. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 41 |
| [`customer_contacts`](HISP_Diccionario_Base_de_Datos_V2.md#customer_contacts) | Personas de contacto de un cliente. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 7 |
| [`customer_services`](HISP_Diccionario_Base_de_Datos_V2.md#customer_services) | Servicio asociado a un cliente. Los datos comerciales son registrales, no un flujo de contratación. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 47 |
| [`service_changes`](HISP_Diccionario_Base_de_Datos_V2.md#service_changes) | Historial de cambios de los servicios de clientes. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 7 |
| [`customer_service_equipment`](HISP_Diccionario_Base_de_Datos_V2.md#customer_service_equipment) | Asignación de un equipo de inventario a un servicio contratado. | 31. `20261222110000_customer_service_equipment` | 10 |
| [`whatsapp_sessions`](HISP_Diccionario_Base_de_Datos_V2.md#whatsapp_sessions) | Sesión de WhatsApp vinculada mediante Baileys. El frontend solo consulta estado e identificador. | 32. `20261222150000_customer_reminders` | 9 |
| [`customer_reminder_rules`](HISP_Diccionario_Base_de_Datos_V2.md#customer_reminder_rules) | Regla de recordatorio automático de clientes por WhatsApp. | 32. `20261222150000_customer_reminders` | 16 |
| [`customer_reminder_moments`](HISP_Diccionario_Base_de_Datos_V2.md#customer_reminder_moments) | Momentos de envío de una regla de recordatorio. | 32. `20261222150000_customer_reminders` | 6 |
| [`customer_reminder_recipients`](HISP_Diccionario_Base_de_Datos_V2.md#customer_reminder_recipients) | Destinatarios de recordatorios de clientes. | 32. `20261222150000_customer_reminders` | 2 |
| [`customer_reminder_dispatches`](HISP_Diccionario_Base_de_Datos_V2.md#customer_reminder_dispatches) | Historial de envíos de recordatorios de clientes. | 32. `20261222150000_customer_reminders` | 20 |

### 5.4 Catálogo de servicios y contratos

Primero se crearon planes y contratos de servicio. Después se añadió un segundo conjunto para contratos comerciales y flujos configurables, y finalmente archivos contractuales y procesos precontractuales. Ambos conjuntos coexisten.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`service_types`](HISP_Diccionario_Base_de_Datos_V2.md#service_types) | Tipo de servicio administrable. Sin catálogo inventado; se carga por negocio. | 12. `20261214120000_sprint2_close_and_ops_modules` | 12 |
| [`service_plans`](HISP_Diccionario_Base_de_Datos_V2.md#service_plans) | Plan comercial reutilizable. No es el servicio contratado del cliente. | 12. `20261214120000_sprint2_close_and_ops_modules` | 22 |
| [`commercial_agreements`](HISP_Diccionario_Base_de_Datos_V2.md#commercial_agreements) | Convenio/acuerdo comercial o de infraestructura. Vinculado a cliente sin duplicar ficha. | 12. `20261214120000_sprint2_close_and_ops_modules` | 16 |
| [`service_contracts`](HISP_Diccionario_Base_de_Datos_V2.md#service_contracts) | Contrato estructurado. Fase 1 no almacena archivos adjuntos. | 12. `20261214120000_sprint2_close_and_ops_modules` | 24 |
| [`contract_stage_entries`](HISP_Diccionario_Base_de_Datos_V2.md#contract_stage_entries) | Registro de etapas de un contrato de servicio. | 12. `20261214120000_sprint2_close_and_ops_modules` | 11 |
| [`contract_modifications`](HISP_Diccionario_Base_de_Datos_V2.md#contract_modifications) | Modificaciones de contratos de servicio. | 12. `20261214120000_sprint2_close_and_ops_modules` | 9 |
| [`contract_service_links`](HISP_Diccionario_Base_de_Datos_V2.md#contract_service_links) | Vinculación entre contratos y servicios de clientes. | 12. `20261214120000_sprint2_close_and_ops_modules` | 3 |
| [`flow_templates`](HISP_Diccionario_Base_de_Datos_V2.md#flow_templates) | Plantilla reutilizable de flujo contractual (sin empresa obligatoria). | 16. `20261215180000_commercial_contracts_flow_templates` | 10 |
| [`flow_template_versions`](HISP_Diccionario_Base_de_Datos_V2.md#flow_template_versions) | Versiones de las plantillas de flujo contractual. | 16. `20261215180000_commercial_contracts_flow_templates` | 8 |
| [`flow_stages`](HISP_Diccionario_Base_de_Datos_V2.md#flow_stages) | Etapas definidas en una versión de plantilla. | 16. `20261215180000_commercial_contracts_flow_templates` | 11 |
| [`flow_stage_blocks`](HISP_Diccionario_Base_de_Datos_V2.md#flow_stage_blocks) | Bloques que componen una etapa de plantilla. | 16. `20261215180000_commercial_contracts_flow_templates` | 8 |
| [`commercial_contracts`](HISP_Diccionario_Base_de_Datos_V2.md#commercial_contracts) | Registro comercial de contratos, adendas y órdenes de servicio. | 16. `20261215180000_commercial_contracts_flow_templates` | 25 |
| [`commercial_contract_files`](HISP_Diccionario_Base_de_Datos_V2.md#commercial_contract_files) | Archivos adjuntos de contratos comerciales. | 35. `20261222170000_contract_files_and_processes` | 10 |
| [`contractual_processes`](HISP_Diccionario_Base_de_Datos_V2.md#contractual_processes) | Proceso precontractual. No es un contrato formal. | 35. `20261222170000_contract_files_and_processes` | 24 |
| [`contractual_process_owners`](HISP_Diccionario_Base_de_Datos_V2.md#contractual_process_owners) | Responsables de procesos precontractuales. | 35. `20261222170000_contract_files_and_processes` | 4 |
| [`contract_flow_instances`](HISP_Diccionario_Base_de_Datos_V2.md#contract_flow_instances) | Instancia operativa del flujo vinculada a un contrato o a un proceso precontractual. | 17. `20261215200000_contract_flow_instances` | 11 |
| [`contract_flow_stages`](HISP_Diccionario_Base_de_Datos_V2.md#contract_flow_stages) | Etapas de una instancia de flujo contractual. | 17. `20261215200000_contract_flow_instances` | 18 |
| [`contract_flow_events`](HISP_Diccionario_Base_de_Datos_V2.md#contract_flow_events) | Eventos registrados durante la ejecución de un flujo contractual. | 17. `20261215200000_contract_flow_instances` | 8 |

### 5.5 Proveedores e infraestructura de red

Los proveedores comenzaron con una ficha básica y sus servicios. Luego se agregaron contactos, cuentas bancarias, registros administrativos de servicios y proveedores externos. La infraestructura de red obtuvo tablas propias para nodos, archivos e historial.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`suppliers`](HISP_Diccionario_Base_de_Datos_V2.md#suppliers) | Proveedores de cada empresa. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 26 |
| [`supplier_contacts`](HISP_Diccionario_Base_de_Datos_V2.md#supplier_contacts) | Personas de contacto de un proveedor. | 9. `20261212190000_suppliers_devices_and_grants` | 11 |
| [`supplier_bank_accounts`](HISP_Diccionario_Base_de_Datos_V2.md#supplier_bank_accounts) | Cuenta bancaria cifrada. Las vistas ordinarias solo reciben los últimos dígitos. | 9. `20261212190000_suppliers_devices_and_grants` | 15 |
| [`supplier_services`](HISP_Diccionario_Base_de_Datos_V2.md#supplier_services) | Servicios contratados a proveedores. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 34 |
| [`supplier_service_changes`](HISP_Diccionario_Base_de_Datos_V2.md#supplier_service_changes) | Historial de cambios de servicios de proveedores. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 7 |
| [`company_service_records`](HISP_Diccionario_Base_de_Datos_V2.md#company_service_records) | Registro administrativo de servicios contratados (BD-SERVICIOS). Distinto del catálogo comercial y de SupplierService. | 15. `20261214210000_company_service_records` | 27 |
| [`node_rentals`](HISP_Diccionario_Base_de_Datos_V2.md#node_rentals) | Alquileres de nodos asociados a proveedores. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 12 |
| [`network_nodes`](HISP_Diccionario_Base_de_Datos_V2.md#network_nodes) | Nodo de infraestructura de red (directorio, monitoreo y ficha de predio). | 21. `20261217120000_network_nodes` | 48 |
| [`network_node_media`](HISP_Diccionario_Base_de_Datos_V2.md#network_node_media) | Archivos multimedia de los nodos de red. | 22. `20261217180000_network_nodes_directory` | 10 |
| [`network_node_status_history`](HISP_Diccionario_Base_de_Datos_V2.md#network_node_status_history) | Historial de estados de los nodos de red. | 22. `20261217180000_network_nodes_directory` | 7 |

### 5.6 Almacén e inventario

El almacén comenzó con catálogos, productos y un kardex. Posteriormente se añadieron documentos de entrada y salida con detalle y responsables, manteniendo el kardex y vinculándolo con esos documentos.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`product_categories`](HISP_Diccionario_Base_de_Datos_V2.md#product_categories) | Categorías de productos. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 9 |
| [`brands`](HISP_Diccionario_Base_de_Datos_V2.md#brands) | Marcas de productos. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 7 |
| [`units_of_measure`](HISP_Diccionario_Base_de_Datos_V2.md#units_of_measure) | Catálogo global de unidades. No pertenece a una empresa. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 7 |
| [`warehouses`](HISP_Diccionario_Base_de_Datos_V2.md#warehouses) | Almacenes de cada empresa. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 9 |
| [`products`](HISP_Diccionario_Base_de_Datos_V2.md#products) | Catálogo de productos de inventario. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 18 |
| [`inventory_movements`](HISP_Diccionario_Base_de_Datos_V2.md#inventory_movements) | Movimientos del kardex de inventario. | 7. `20261211230000_sprint2_customers_suppliers_warehouse` | 23 |
| [`warehouse_movements`](HISP_Diccionario_Base_de_Datos_V2.md#warehouse_movements) | Documento de movimiento de almacén: cabecera de entradas y salidas. | 38. `20261223120000_warehouse_movements` | 25 |
| [`warehouse_movement_items`](HISP_Diccionario_Base_de_Datos_V2.md#warehouse_movement_items) | Detalle de productos de un documento de movimiento de almacén. | 38. `20261223120000_warehouse_movements` | 15 |
| [`warehouse_movement_responsibles`](HISP_Diccionario_Base_de_Datos_V2.md#warehouse_movement_responsibles) | Empleados responsables de un movimiento de almacén. | 38. `20261223120000_warehouse_movements` | 3 |

### 5.7 Tareas, órdenes de trabajo y aplicación móvil

Las tareas nacieron asociadas a órdenes de trabajo y luego pudieron registrarse de forma independiente. El seguimiento técnico agregó comentarios, aprobaciones y ubicaciones. El acceso móvil se dividió entre dispositivos enrolados y autorizaciones de uso de la aplicación.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`work_orders`](HISP_Diccionario_Base_de_Datos_V2.md#work_orders) | Órdenes de trabajo. | 12. `20261214120000_sprint2_close_and_ops_modules` | 21 |
| [`work_tasks`](HISP_Diccionario_Base_de_Datos_V2.md#work_tasks) | Tareas operativas, independientes o asociadas a una orden. | 12. `20261214120000_sprint2_close_and_ops_modules` | 25 |
| [`task_assignments`](HISP_Diccionario_Base_de_Datos_V2.md#task_assignments) | Asignaciones de tareas. | 12. `20261214120000_sprint2_close_and_ops_modules` | 8 |
| [`task_status_history`](HISP_Diccionario_Base_de_Datos_V2.md#task_status_history) | Historial de estados de las tareas. | 12. `20261214120000_sprint2_close_and_ops_modules` | 8 |
| [`task_evidences`](HISP_Diccionario_Base_de_Datos_V2.md#task_evidences) | Evidencias adjuntas a las tareas. | 12. `20261214120000_sprint2_close_and_ops_modules` | 9 |
| [`task_checklist_items`](HISP_Diccionario_Base_de_Datos_V2.md#task_checklist_items) | Elementos de la lista de verificación de una tarea. | 18. `20261216120000_work_tasks_summary_and_registration` | 9 |
| [`task_evidence_requirements`](HISP_Diccionario_Base_de_Datos_V2.md#task_evidence_requirements) | Evidencias requeridas para una tarea. | 18. `20261216120000_work_tasks_summary_and_registration` | 6 |
| [`task_comments`](HISP_Diccionario_Base_de_Datos_V2.md#task_comments) | Comentarios de seguimiento de una tarea. | 19. `20261216180000_technical_follow_up` | 7 |
| [`technician_location_reports`](HISP_Diccionario_Base_de_Datos_V2.md#technician_location_reports) | Ubicaciones reportadas por los técnicos para el seguimiento técnico. | 19. `20261216180000_technical_follow_up` | 10 |
| [`conformity_acts`](HISP_Diccionario_Base_de_Datos_V2.md#conformity_acts) | Actas de conformidad. | 12. `20261214120000_sprint2_close_and_ops_modules` | 7 |
| [`act_signatures`](HISP_Diccionario_Base_de_Datos_V2.md#act_signatures) | Firmas de las actas de conformidad. | 12. `20261214120000_sprint2_close_and_ops_modules` | 5 |
| [`enrolled_devices`](HISP_Diccionario_Base_de_Datos_V2.md#enrolled_devices) | Dispositivo enrolado por la app. La MAC no se usa como identidad. | 9. `20261212190000_suppliers_devices_and_grants` | 10 |
| [`mobile_app_accesses`](HISP_Diccionario_Base_de_Datos_V2.md#mobile_app_accesses) | Autorización administrativa para H-ISP App. Distinta del enrolamiento del dispositivo. | 27. `20261218150000_mobile_app_access` | 10 |

### 5.8 Facturación y cobranza

La facturación y la cobranza se crearon juntas. Facturación incorporó comprobantes recibidos, más datos tributarios y adjuntos. Cobranza incorporó cuentas receptoras, evidencia de pago y cargos adicionales separados. Los periodos mensuales de cobranza se agrupan mediante `collection_obligations.period_label`, sin una tabla adicional de periodos.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`document_series`](HISP_Diccionario_Base_de_Datos_V2.md#document_series) | Serie y correlativo por empresa y tipo documental. Reserva en transacción. | 13. `20261214150000_sprint3_billing_collections` | 9 |
| [`billing_concepts`](HISP_Diccionario_Base_de_Datos_V2.md#billing_concepts) | Concepto facturable. Los precios históricos no alteran documentos emitidos. | 13. `20261214150000_sprint3_billing_collections` | 11 |
| [`billing_concept_prices`](HISP_Diccionario_Base_de_Datos_V2.md#billing_concept_prices) | Precios de los conceptos de facturación. | 13. `20261214150000_sprint3_billing_collections` | 8 |
| [`billing_documents`](HISP_Diccionario_Base_de_Datos_V2.md#billing_documents) | Documento emitido o en borrador. Emisión electrónica productiva deshabilitada hasta validación. | 13. `20261214150000_sprint3_billing_collections` | 53 |
| [`billing_document_lines`](HISP_Diccionario_Base_de_Datos_V2.md#billing_document_lines) | Detalle de los documentos de facturación. | 13. `20261214150000_sprint3_billing_collections` | 12 |
| [`billing_document_attachments`](HISP_Diccionario_Base_de_Datos_V2.md#billing_document_attachments) | Archivos adjuntos de los comprobantes de facturación. | 39. `20261224100000_billing_internal_vouchers` | 13 |
| [`received_billing_documents`](HISP_Diccionario_Base_de_Datos_V2.md#received_billing_documents) | Comprobante recibido de proveedor. Independiente de la emisión de COTAS. | 28. `20261218160000_billing_boletas` | 33 |
| [`received_billing_document_lines`](HISP_Diccionario_Base_de_Datos_V2.md#received_billing_document_lines) | Detalle de los comprobantes recibidos de proveedores. | 28. `20261218160000_billing_boletas` | 10 |
| [`collection_obligations`](HISP_Diccionario_Base_de_Datos_V2.md#collection_obligations) | Obligación de cobranza. No se marca pagada al emitir el documento. | 13. `20261214150000_sprint3_billing_collections` | 16 |
| [`collection_payments`](HISP_Diccionario_Base_de_Datos_V2.md#collection_payments) | Pagos aplicados a obligaciones de cobranza. | 13. `20261214150000_sprint3_billing_collections` | 24 |
| [`collection_payment_charges`](HISP_Diccionario_Base_de_Datos_V2.md#collection_payment_charges) | Cargos adicionales independientes asociados a un pago. | 40. `20261224130000_collection_payment_registration` | 7 |
| [`collection_receiving_accounts`](HISP_Diccionario_Base_de_Datos_V2.md#collection_receiving_accounts) | Cuentas, cajas o canales que reciben pagos. | 40. `20261224130000_collection_payment_registration` | 10 |
| [`collection_charge_types`](HISP_Diccionario_Base_de_Datos_V2.md#collection_charge_types) | Catálogo de tipos de cargos adicionales de cobranza. | 40. `20261224130000_collection_payment_registration` | 7 |
| [`cash_handovers`](HISP_Diccionario_Base_de_Datos_V2.md#cash_handovers) | Rendición de efectivo / visto bueno operativo. | 13. `20261214150000_sprint3_billing_collections` | 12 |

### 5.9 Centro de actividad y notificaciones

Se creó un dominio nuevo para programar actividades, definir destinatarios y canales, registrar entregas y mostrar notificaciones a cada usuario.

| Tabla | Propósito | Creada en | Columnas actuales |
|---|---|---|---:|
| [`activities`](HISP_Diccionario_Base_de_Datos_V2.md#activities) | Programación del Centro de actividad (recordatorios y avisos). | 23. `20261217190000_activity_center` | 30 |
| [`activity_recipients`](HISP_Diccionario_Base_de_Datos_V2.md#activity_recipients) | Destinatarios de una actividad. | 23. `20261217190000_activity_center` | 11 |
| [`activity_segments`](HISP_Diccionario_Base_de_Datos_V2.md#activity_segments) | Segmentos de destinatarios de una actividad. | 23. `20261217190000_activity_center` | 7 |
| [`activity_channels`](HISP_Diccionario_Base_de_Datos_V2.md#activity_channels) | Canales de comunicación de una actividad. | 23. `20261217190000_activity_center` | 6 |
| [`activity_reminders`](HISP_Diccionario_Base_de_Datos_V2.md#activity_reminders) | Recordatorios programados de una actividad. | 23. `20261217190000_activity_center` | 6 |
| [`activity_notification_deliveries`](HISP_Diccionario_Base_de_Datos_V2.md#activity_notification_deliveries) | Entregas de notificaciones de actividades. | 23. `20261217190000_activity_center` | 12 |
| [`user_notifications`](HISP_Diccionario_Base_de_Datos_V2.md#user_notifications) | Notificaciones individuales de los usuarios. | 26. `20261217213000_user_notifications` | 15 |

## 6. Comparación con el diseño preliminar V1

El diseño preliminar V1 describe 80 tablas. De ellas, 30 existen hoy con el mismo nombre. La base actual contiene 80 tablas cuyos nombres no aparecen como tablas definidas en V1. La coincidencia de nombre no implica que todos los campos sean iguales.

**Tablas que conservan el nombre propuesto:** `companies`, `company_settings`, `users`, `user_company_memberships`, `roles`, `user_role_assignments`, `modules`, `permissions`, `role_permissions`, `user_data_scopes`, `user_sessions`, `user_verification_codes`, `customers`, `customer_contacts`, `service_types`, `service_plans`, `customer_services`, `commercial_agreements`, `contract_modifications`, `suppliers`, `supplier_contacts`, `supplier_services`, `document_series`, `billing_documents`, `billing_concepts`, `customer_service_equipment`, `inventory_movements`, `work_tasks`, `audit_logs`, `outbox_events`.

**Tablas propuestas en V1 que no existen con ese nombre:** `customer_types`, `customer_accounts`, `customer_addresses`, `service_plan_prices`, `nodes`, `contracts`, `contract_services`, `contract_stages`, `contract_stage_history`, `service_commercial_conditions`, `supplier_contracts`, `supplier_contract_changes`, `supplier_invoices`, `supplier_payments`, `supplier_payment_allocations`, `supplier_node_rentals`, `currencies`, `exchange_rates`, `payment_methods`, `document_types`, `billing_document_items`, `billing_document_status_history`, `document_delivery_records`, `customer_obligations`, `customer_payments`, `customer_payment_allocations`, `withholding_records`, `collection_settlements`, `collection_settlement_items`, `equipment_types`, `equipment`, `equipment_movements`, `inventory_items`, `interventions`, `intervention_assignees`, `service_acts`, `service_act_signatures`, `intervention_equipment_details`, `intervention_measurements`, `intervention_evidences`, `intervention_checklist_items`, `user_devices`, `mobile_sync_batches`, `mobile_sync_operations`, `mobile_sync_conflicts`, `work_task_assignees`, `user_location_events`, `notification_templates`, `notification_rules`, `notifications`.

Algunas funciones propuestas se implementaron con otros nombres o se integraron en otras tablas. La siguiente tabla muestra correspondencias funcionales; no representa un renombrado ejecutado por una migración.

| Área | Propuesta V1 | Implementación actual |
|---|---|---|
| Direcciones del cliente | `customer_addresses` | Campos de dirección de facturación e instalación en `customers`. |
| Nodos de red | `nodes` | `network_nodes`, `network_node_media`, `network_node_status_history`. |
| Contratos | `contracts`, `contract_services`, `contract_stages` | `service_contracts`, `contract_service_links`, `contract_stage_entries`; además, `commercial_contracts` y los flujos contractuales. |
| Proveedores | `supplier_node_rentals`, `supplier_invoices` | `node_rentals`, `received_billing_documents`, `received_billing_document_lines`. |
| Facturación | `billing_document_items` | `billing_document_lines`. |
| Cobranza | `customer_obligations`, `customer_payments`, `customer_payment_allocations` | `collection_obligations` y `collection_payments`; cada pago referencia una obligación. Los cargos adicionales están en `collection_payment_charges`. |
| Rendiciones | `collection_settlements`, `collection_settlement_items` | `cash_handovers`. |
| Inventario | `equipment`, `equipment_movements`, `inventory_items` | `products`, `warehouses`, `inventory_movements`, `warehouse_movements` y sus detalles. |
| Instalaciones | `interventions`, `service_acts`, `service_act_signatures` | `work_orders`, `work_tasks`, `conformity_acts`, `act_signatures`. |
| Móvil y seguimiento | `user_devices`, `user_location_events` | `enrolled_devices`, `mobile_app_accesses`, `technician_location_reports`. |
| Tareas | `work_task_assignees` | `task_assignments`. |
| Notificaciones | `notification_rules`, `notifications` | `activities` y sus tablas relacionadas, `user_notifications`, `customer_reminder_rules`. |

V1 dejó fuera de su alcance inicial un repositorio documental general para contratos. La migración 35 incorporó `commercial_contract_files` para adjuntar archivos a contratos comerciales. V1 también indicaba el uso de códigos de barras; la implementación actual de almacén incluye además `qr_code` en el detalle de movimientos.

Otras tablas propuestas, como catálogos independientes de monedas y tipos de cambio o tablas de sincronización móvil, no tienen una tabla homónima en la base actual. Los importes actuales suelen guardar la moneda en una columna de la propia tabla.

## 7. Relaciones principales actuales

Los diagramas muestran una selección de relaciones obtenidas de las claves foráneas vigentes. Se omiten muchas relaciones comunes hacia `companies` y `users` para facilitar la lectura.

### 7.1 Clientes, servicios y contratos

```mermaid
erDiagram
    commercial_contracts ||--o{ commercial_contract_files : "contract_id"
    commercial_contracts |o--o{ contract_flow_instances : "contract_id"
    contractual_processes |o--o{ contract_flow_instances : "process_id"
    service_contracts ||--o{ contract_service_links : "contract_id"
    customer_services ||--o{ contract_service_links : "service_id"
    customers ||--o{ customer_contacts : "customer_id"
    customer_services ||--o{ customer_service_equipment : "service_id"
    customers ||--o{ customer_services : "customer_id"
    network_nodes |o--o{ customer_services : "node_id"
    service_plans |o--o{ customer_services : "plan_id"
    customers |o--o{ network_nodes : "customer_id"
    customers ||--o{ service_contracts : "customer_id"
    service_types |o--o{ service_plans : "service_type_id"
```

### 7.2 Facturación y cobranza

```mermaid
erDiagram
    billing_documents ||--o{ billing_document_attachments : "document_id"
    billing_documents ||--o{ billing_document_lines : "document_id"
    customers ||--o{ billing_documents : "customer_id"
    customers ||--o{ collection_obligations : "customer_id"
    billing_documents |o--o{ collection_obligations : "document_id"
    collection_payments ||--o{ collection_payment_charges : "payment_id"
    customers |o--o{ collection_payments : "customer_id"
    collection_obligations ||--o{ collection_payments : "obligation_id"
    collection_receiving_accounts |o--o{ collection_payments : "receiving_account_id"
    received_billing_documents ||--o{ received_billing_document_lines : "document_id"
```

### 7.3 Personal, tareas y almacén

```mermaid
erDiagram
    employees ||--o{ employee_work_schedules : "employee_id"
    company_areas |o--o{ employees : "area_id"
    warehouses |o--o{ inventory_movements : "warehouse_destination_id"
    warehouse_movements |o--o{ inventory_movements : "document_id"
    warehouse_movement_items |o--o{ inventory_movements : "document_item_id"
    warehouses |o--o{ inventory_movements : "warehouse_origin_id"
    products ||--o{ inventory_movements : "product_id"
    employees |o--o{ inventory_movements : "technician_id"
    payroll_settlements ||--o{ payroll_concepts : "settlement_id"
    employees ||--o{ payroll_settlements : "employee_id"
    employees ||--o{ task_assignments : "employee_id"
    work_tasks ||--o{ task_assignments : "task_id"
    employees ||--o{ technician_location_reports : "employee_id"
    work_tasks |o--o{ technician_location_reports : "task_id"
    warehouse_movements ||--o{ warehouse_movement_items : "movement_id"
    products ||--o{ warehouse_movement_items : "product_id"
    warehouse_movement_items |o--o{ warehouse_movement_items : "source_item_id"
    employees ||--o{ warehouse_movement_responsibles : "employee_id"
    warehouse_movements ||--o{ warehouse_movement_responsibles : "movement_id"
    warehouse_movements |o--o{ warehouse_movements : "source_movement_id"
    warehouses ||--o{ warehouse_movements : "warehouse_id"
    employees |o--o{ work_orders : "supervisor_employee_id"
    work_tasks |o--o{ work_tasks : "predecessor_task_id"
    work_orders |o--o{ work_tasks : "work_order_id"
```

Cada línea representa una clave foránea de la tabla de la derecha hacia la tabla de la izquierda. Cuando la clave foránea admite valores nulos, el diagrama muestra la relación como opcional. La cardinalidad máxima de relaciones únicas se consulta en el diccionario.

## 8. Tratamiento de datos existentes

Las ampliaciones conservaron los registros anteriores mediante valores iniciales y actualizaciones dentro de las propias migraciones:

- Los estados de usuarios y proveedores se derivaron de su indicador de actividad.
- Las tareas existentes recibieron un código y sus estados anteriores se normalizaron.
- Los servicios con nota de IPTV quedaron marcados con IPTV habilitado.
- Los registros de servicios con proveedor registrado recibieron el tipo `REGISTERED`.
- Los movimientos de inventario anteriores se vincularon con documentos de almacén generados por la migración.
- Los pagos anteriores recibieron el cliente de su obligación, el importe recibido y una fecha y hora basadas en la fecha de pago.

Los archivos, fotografías y evidencias se guardan en almacenamiento de archivos; la base de datos conserva sus rutas y metadatos. El directorio de archivos de empresa es compartido por varios módulos.

## 9. Verificación y observaciones

- Las 43 migraciones figuran como finalizadas en la base local, sin migraciones revertidas.
- Las 111 tablas de aplicación de PostgreSQL coinciden con los 111 modelos de Prisma.
### Documentos complementarios por módulo

- [Informe del modelo de base de datos de Almacén](almacen/Informe_Modelo_BD_Almacen_H_ISP.md)
- [Informe del módulo Almacén](almacen/Informe_Modulo_Almacen_Corporacion_ISONET.md)
- [Informe del modelo de base de datos de Empleados](Personal/Informe_Modelo_BD_Empleados_H_ISP.md)

## 10. Cómo mantener actualizada esta documentación

1. Modificar `backend/prisma/schema.prisma` y crear una nueva migración; conservar sin cambios las migraciones ya aplicadas.
2. Aplicar la migración con `npx prisma migrate deploy` desde `backend/`.
3. Agregar la migración a la cronología de este documento y actualizar el dominio correspondiente.
4. Actualizar en el diccionario las columnas, relaciones e índices afectados.
5. Si se elimina una tabla, registrar su retiro y comprobar antes que otros módulos no la utilicen.
