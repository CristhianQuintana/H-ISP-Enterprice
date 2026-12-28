# H-ISP — Diccionario de datos de la base actual

## Versión 2.0 — 26/12/2026

Diccionario de las 110 tablas de aplicación vigentes en PostgreSQL. Se generó a partir del catálogo de la base local `hisp` y de las descripciones de `backend/prisma/schema.prisma`. La historia de los cambios está en [Evolución de la base de datos V2](HISP_Evolucion_Base_de_Datos_V2.md).

La columna «Origen» indica la migración que creó la tabla o que agregó posteriormente la columna. Los valores predeterminados son los definidos en PostgreSQL; Prisma puede establecer otros valores desde la aplicación.

## Contenido

- **1. Empresas, identidad y seguridad:** [`companies`](#companies), [`company_settings`](#company_settings), [`company_tax_credentials`](#company_tax_credentials), [`users`](#users), [`user_company_memberships`](#user_company_memberships), [`roles`](#roles), [`user_role_assignments`](#user_role_assignments), [`modules`](#modules), [`permissions`](#permissions), [`role_permissions`](#role_permissions), [`user_data_scopes`](#user_data_scopes), [`user_permission_grants`](#user_permission_grants), [`user_sessions`](#user_sessions), [`user_verification_codes`](#user_verification_codes), [`user_invitations`](#user_invitations), [`platform_settings`](#platform_settings), [`user_form_drafts`](#user_form_drafts), [`audit_logs`](#audit_logs), [`outbox_events`](#outbox_events)
- **2. Personal y pagos de personal:** [`employees`](#employees), [`company_areas`](#company_areas), [`employee_work_schedules`](#employee_work_schedules), [`employee_work_schedule_days`](#employee_work_schedule_days), [`employee_work_schedule_shifts`](#employee_work_schedule_shifts), [`employee_files`](#employee_files), [`payroll_settlements`](#payroll_settlements), [`payroll_concepts`](#payroll_concepts), [`cash_box_requests`](#cash_box_requests), [`cash_box_request_items`](#cash_box_request_items)
- **3. Clientes, servicios y recordatorios:** [`customers`](#customers), [`customer_contacts`](#customer_contacts), [`customer_services`](#customer_services), [`service_changes`](#service_changes), [`customer_service_equipment`](#customer_service_equipment), [`whatsapp_sessions`](#whatsapp_sessions), [`customer_reminder_rules`](#customer_reminder_rules), [`customer_reminder_moments`](#customer_reminder_moments), [`customer_reminder_recipients`](#customer_reminder_recipients), [`customer_reminder_dispatches`](#customer_reminder_dispatches)
- **4. Catálogo de servicios y contratos:** [`service_types`](#service_types), [`service_plans`](#service_plans), [`commercial_agreements`](#commercial_agreements), [`service_contracts`](#service_contracts), [`contract_stage_entries`](#contract_stage_entries), [`contract_modifications`](#contract_modifications), [`contract_service_links`](#contract_service_links), [`flow_templates`](#flow_templates), [`flow_template_versions`](#flow_template_versions), [`flow_stages`](#flow_stages), [`flow_stage_blocks`](#flow_stage_blocks), [`commercial_contracts`](#commercial_contracts), [`commercial_contract_files`](#commercial_contract_files), [`contractual_processes`](#contractual_processes), [`contractual_process_owners`](#contractual_process_owners), [`contract_flow_instances`](#contract_flow_instances), [`contract_flow_stages`](#contract_flow_stages), [`contract_flow_events`](#contract_flow_events)
- **5. Proveedores e infraestructura de red:** [`suppliers`](#suppliers), [`supplier_contacts`](#supplier_contacts), [`supplier_bank_accounts`](#supplier_bank_accounts), [`supplier_services`](#supplier_services), [`supplier_service_changes`](#supplier_service_changes), [`company_service_records`](#company_service_records), [`node_rentals`](#node_rentals), [`network_nodes`](#network_nodes), [`network_node_media`](#network_node_media), [`network_node_status_history`](#network_node_status_history)
- **6. Almacén e inventario:** [`product_categories`](#product_categories), [`brands`](#brands), [`units_of_measure`](#units_of_measure), [`warehouses`](#warehouses), [`products`](#products), [`inventory_movements`](#inventory_movements), [`warehouse_movements`](#warehouse_movements), [`warehouse_movement_items`](#warehouse_movement_items), [`warehouse_movement_responsibles`](#warehouse_movement_responsibles)
- **7. Tareas, órdenes de trabajo y aplicación móvil:** [`work_orders`](#work_orders), [`work_tasks`](#work_tasks), [`task_assignments`](#task_assignments), [`task_status_history`](#task_status_history), [`task_evidences`](#task_evidences), [`task_checklist_items`](#task_checklist_items), [`task_evidence_requirements`](#task_evidence_requirements), [`task_comments`](#task_comments), [`technician_location_reports`](#technician_location_reports), [`conformity_acts`](#conformity_acts), [`act_signatures`](#act_signatures), [`enrolled_devices`](#enrolled_devices), [`mobile_app_accesses`](#mobile_app_accesses)
- **8. Facturación y cobranza:** [`document_series`](#document_series), [`billing_concepts`](#billing_concepts), [`billing_concept_prices`](#billing_concept_prices), [`billing_documents`](#billing_documents), [`billing_document_lines`](#billing_document_lines), [`billing_document_attachments`](#billing_document_attachments), [`received_billing_documents`](#received_billing_documents), [`received_billing_document_lines`](#received_billing_document_lines), [`collection_obligations`](#collection_obligations), [`collection_payments`](#collection_payments), [`collection_payment_charges`](#collection_payment_charges), [`collection_receiving_accounts`](#collection_receiving_accounts), [`collection_charge_types`](#collection_charge_types), [`cash_handovers`](#cash_handovers)
- **9. Centro de actividad y notificaciones:** [`activities`](#activities), [`activity_recipients`](#activity_recipients), [`activity_segments`](#activity_segments), [`activity_channels`](#activity_channels), [`activity_reminders`](#activity_reminders), [`activity_notification_deliveries`](#activity_notification_deliveries), [`user_notifications`](#user_notifications)

## 1. Empresas, identidad y seguridad

<a id="companies"></a>

### companies

Empresa del grupo que opera en la plataforma.

**Modelo Prisma:** `Company`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `code` | `varchar(30)` | No | — | 1 | — |
| `legal_name` | `varchar(200)` | No | — | 1 | — |
| `trade_name` | `varchar(200)` | Sí | — | 1 | — |
| `tax_id` | `varchar(20)` | Sí | — | 1 | — |
| `email` | `varchar(254)` | Sí | — | 1 | — |
| `phone` | `varchar(30)` | Sí | — | 1 | — |
| `address` | `text` | Sí | — | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |
| `updated_at` | `timestamptz` | No | — | 1 | — |
| `ubigeo` | `varchar(6)` | Sí | — | 5 | — |
| `location_department` | `varchar(80)` | Sí | — | 5 | — |
| `location_province` | `varchar(80)` | Sí | — | 5 | — |
| `location_district` | `varchar(80)` | Sí | — | 5 | — |
| `taxpayer_status` | `varchar(80)` | Sí | — | 5 | — |
| `taxpayer_condition` | `varchar(80)` | Sí | — | 5 | — |
| `billing_environment` | `varchar(20)` | No | `'SANDBOX'::character varying` | 5 | — |
| `logo_path` | `text` | Sí | — | 5 | — |
| `logo_file_name` | `varchar(255)` | Sí | — | 5 | — |
| `logo_mime_type` | `varchar(100)` | Sí | — | 5 | — |
| `logo_size_bytes` | `bigint` | Sí | — | 5 | — |
| `logo_updated_at` | `timestamptz` | Sí | — | 5 | — |
| `taxpayer_type` | `varchar(120)` | Sí | — | 6 | — |
| `retention_agent` | `varchar(20)` | Sí | — | 6 | — |
| `perception_agent` | `varchar(20)` | Sí | — | 6 | — |
| `fuel_perception_agent` | `varchar(40)` | Sí | — | 6 | — |
| `good_taxpayer` | `varchar(20)` | Sí | — | 6 | — |

**Claves y restricciones:**

- `companies_billing_environment_check`: `CHECK (((billing_environment)::text = ANY ((ARRAY['SANDBOX'::character varying, 'PRODUCTION'::character varying])::text[])))`
- `companies_logo_size_check`: `CHECK (((logo_size_bytes IS NULL) OR (logo_size_bytes > 0)))`
- `companies_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `companies_code_key`: único `USING btree (code)`
- `companies_tax_id_key`: único `USING btree (tax_id)`

<a id="company_settings"></a>

### company_settings

Configuración operativa de una empresa. No almacena secretos.

**Modelo Prisma:** `CompanySetting`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `company_id` | `uuid` | No | — | 1 | — |
| `setting_key` | `varchar(100)` | No | — | 1 | — |
| `setting_value` | `jsonb` | No | — | 1 | — |
| `description` | `text` | Sí | — | 1 | — |
| `updated_at` | `timestamptz` | No | — | 1 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 1 | — |

**Claves y restricciones:**

- `company_settings_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `company_settings_pkey`: `PRIMARY KEY (id)`
- `company_settings_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `company_settings_company_id_setting_key_key`: único `USING btree (company_id, setting_key)`

<a id="company_tax_credentials"></a>

### company_tax_credentials

Credenciales tributarias de una empresa. Los secretos se guardan cifrados.

**Modelo Prisma:** `CompanyTaxCredential`. **Creada en:** [20261211210000_company_profile_and_employee_pay](../../../backend/prisma/migrations/20261211210000_company_profile_and_employee_pay/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `company_id` | `uuid` | No | — | 5 | — |
| `sol_user_cipher` | `text` | Sí | — | 5 | — |
| `sol_secret_cipher` | `text` | Sí | — | 5 | — |
| `sol_user_hint` | `varchar(8)` | Sí | — | 5 | — |
| `certificate_path` | `text` | Sí | — | 5 | — |
| `certificate_file_name` | `varchar(255)` | Sí | — | 5 | — |
| `certificate_password_cipher` | `text` | Sí | — | 5 | — |
| `certificate_status` | `varchar(20)` | No | `'NONE'::character varying` | 5 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 5 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 5 | — |

**Claves y restricciones:**

- `company_tax_credentials_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `company_tax_credentials_pkey`: `PRIMARY KEY (company_id)`
- `company_tax_credentials_status_check`: `CHECK (((certificate_status)::text = ANY ((ARRAY['NONE'::character varying, 'CONFIGURED'::character varying, 'ERROR'::character varying])::text[])))`
- `company_tax_credentials_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

<a id="users"></a>

### users

Identidad de una persona. El correo se guarda normalizado en minúsculas.

**Modelo Prisma:** `User`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `first_name` | `varchar(100)` | No | — | 1 | — |
| `last_name` | `varchar(150)` | No | — | 1 | — |
| `email` | `varchar(254)` | No | — | 1 | — |
| `phone` | `varchar(30)` | Sí | — | 1 | — |
| `password_hash` | `text` | Sí | — | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |
| `last_login_at` | `timestamptz` | Sí | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |
| `updated_at` | `timestamptz` | No | — | 1 | — |
| `account_status` | `varchar(32)` | No | `'ACTIVE'::character varying` | 3 | — |
| `activated_at` | `timestamptz` | Sí | — | 3 | — |
| `photo_path` | `text` | Sí | — | 11 | — |
| `photo_file_name` | `varchar(255)` | Sí | — | 11 | — |
| `photo_mime_type` | `varchar(100)` | Sí | — | 11 | — |
| `photo_size_bytes` | `bigint` | Sí | — | 11 | — |
| `photo_updated_at` | `timestamptz` | Sí | — | 11 | — |
| `scoped_access` | `boolean` | No | `false` | 43 | Limita la cuenta a sus empresas asignadas y aplica permisos personalizados. Las cuentas anteriores conservan `false`. |
| `credential_mode` | `varchar(20)` | Sí | — | 43 | Modalidad de credenciales iniciales: `invitation` o `admin_password`. |

**Claves y restricciones:**

- `users_account_status_check`: `CHECK (((account_status)::text = ANY ((ARRAY['PENDING_ACTIVATION'::character varying, 'ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `users_credential_mode_check`: `CHECK (credential_mode IS NULL OR credential_mode IN ('invitation', 'admin_password'))`
- `users_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `users_email_key`: único `USING btree (email)`

<a id="user_company_memberships"></a>

### user_company_memberships

Vinculación de usuarios con las empresas a las que pertenecen.

**Modelo Prisma:** `UserCompanyMembership`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `user_id` | `uuid` | No | — | 1 | — |
| `company_id` | `uuid` | No | — | 1 | — |
| `is_default` | `boolean` | No | — | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |

**Claves y restricciones:**

- `user_company_memberships_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_company_memberships_pkey`: `PRIMARY KEY (id)`
- `user_company_memberships_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_company_memberships_company_id_idx`: `USING btree (company_id)`
- `user_company_memberships_user_id_company_id_key`: único `USING btree (user_id, company_id)`

<a id="roles"></a>

### roles

Roles de acceso.

**Modelo Prisma:** `Role`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `code` | `varchar(50)` | No | — | 1 | — |
| `name` | `varchar(100)` | No | — | 1 | — |
| `description` | `text` | Sí | — | 1 | — |
| `is_system_role` | `boolean` | No | — | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |

**Claves y restricciones:**

- `roles_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `roles_code_key`: único `USING btree (code)`

<a id="user_role_assignments"></a>

### user_role_assignments

Asignación de roles a usuarios, con alcance global o por empresa.

**Modelo Prisma:** `UserRoleAssignment`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `user_id` | `uuid` | No | — | 1 | — |
| `role_id` | `uuid` | No | — | 1 | — |
| `company_id` | `uuid` | Sí | — | 1 | — |
| `assigned_by_user_id` | `uuid` | Sí | — | 1 | — |
| `assigned_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |

**Claves y restricciones:**

- `user_role_assignments_assigned_by_user_id_fkey`: `FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_role_assignments_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_role_assignments_pkey`: `PRIMARY KEY (id)`
- `user_role_assignments_role_id_fkey`: `FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_role_assignments_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_role_assignments_user_id_company_id_idx`: `USING btree (user_id, company_id)`

<a id="modules"></a>

### modules

Catálogo de módulos del sistema.

**Modelo Prisma:** `Module`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `parent_module_id` | `uuid` | Sí | — | 1 | — |
| `code` | `varchar(80)` | No | — | 1 | — |
| `name` | `varchar(120)` | No | — | 1 | — |
| `description` | `text` | Sí | — | 1 | — |
| `is_active` | `boolean` | No | — | 1 | — |

**Claves y restricciones:**

- `modules_parent_module_id_fkey`: `FOREIGN KEY (parent_module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `modules_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `modules_code_key`: único `USING btree (code)`

<a id="permissions"></a>

### permissions

Catálogo de permisos por módulo.

**Modelo Prisma:** `Permission`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `module_id` | `uuid` | No | — | 1 | — |
| `code` | `varchar(120)` | No | — | 1 | — |
| `name` | `varchar(120)` | No | — | 1 | — |
| `action` | `varchar(40)` | No | — | 1 | — |
| `description` | `text` | Sí | — | 1 | — |

**Claves y restricciones:**

- `permissions_module_id_fkey`: `FOREIGN KEY (module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `permissions_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `permissions_code_key`: único `USING btree (code)`
- `permissions_module_id_idx`: `USING btree (module_id)`

<a id="role_permissions"></a>

### role_permissions

Permisos concedidos o denegados a cada rol.

**Modelo Prisma:** `RolePermission`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `role_id` | `uuid` | No | — | 1 | — |
| `permission_id` | `uuid` | No | — | 1 | — |
| `is_granted` | `boolean` | No | — | 1 | — |

**Claves y restricciones:**

- `role_permissions_permission_id_fkey`: `FOREIGN KEY (permission_id) REFERENCES permissions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `role_permissions_pkey`: `PRIMARY KEY (role_id, permission_id)`
- `role_permissions_role_id_fkey`: `FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

<a id="user_data_scopes"></a>

### user_data_scopes

Alcance de datos permitido a un usuario por módulo.

**Modelo Prisma:** `UserDataScope`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `user_id` | `uuid` | No | — | 1 | — |
| `company_id` | `uuid` | Sí | — | 1 | — |
| `module_id` | `uuid` | No | — | 1 | — |
| `scope_type` | `varchar(40)` | No | — | 1 | — |
| `scope_config` | `jsonb` | Sí | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |

**Claves y restricciones:**

- `user_data_scopes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_data_scopes_module_id_fkey`: `FOREIGN KEY (module_id) REFERENCES modules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_data_scopes_pkey`: `PRIMARY KEY (id)`
- `user_data_scopes_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_data_scopes_user_id_company_id_idx`: `USING btree (user_id, company_id)`

<a id="user_permission_grants"></a>

### user_permission_grants

Permisos concedidos directamente a un usuario.

**Modelo Prisma:** `UserPermissionGrant`. **Creada en:** [20261212190000_suppliers_devices_and_grants](../../../backend/prisma/migrations/20261212190000_suppliers_devices_and_grants/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 9 | — |
| `user_id` | `uuid` | No | — | 9 | — |
| `company_id` | `uuid` | Sí | — | 9 | — |
| `permission_code` | `varchar(80)` | No | — | 9 | — |
| `granted_by_user_id` | `uuid` | No | — | 9 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 9 | — |

**Claves y restricciones:**

- `user_permission_grants_pkey`: `PRIMARY KEY (id)`
- `user_permission_grants_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `user_permission_grants_user_idx`: `USING btree (user_id)`

<a id="user_sessions"></a>

### user_sessions

Sesiones autenticadas y contexto de empresa activa.

**Modelo Prisma:** `UserSession`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `user_id` | `uuid` | No | — | 1 | — |
| `session_token_hash` | `text` | No | — | 1 | — |
| `ip_address` | `inet` | Sí | — | 1 | — |
| `user_agent` | `text` | Sí | — | 1 | — |
| `last_activity_at` | `timestamptz` | No | — | 1 | — |
| `expires_at` | `timestamptz` | No | — | 1 | — |
| `revoked_at` | `timestamptz` | Sí | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |
| `active_company_id` | `uuid` | Sí | — | 2 | — |
| `csrf_token_hash` | `text` | No | — | 2 | — |

**Claves y restricciones:**

- `user_sessions_active_company_id_fkey`: `FOREIGN KEY (active_company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_sessions_pkey`: `PRIMARY KEY (id)`
- `user_sessions_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_sessions_session_token_hash_key`: único `USING btree (session_token_hash)`
- `user_sessions_user_id_expires_at_idx`: `USING btree (user_id, expires_at)`

<a id="user_verification_codes"></a>

### user_verification_codes

Códigos de verificación de acceso.

**Modelo Prisma:** `UserVerificationCode`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `user_id` | `uuid` | No | — | 1 | — |
| `code_hash` | `text` | No | — | 1 | — |
| `purpose` | `varchar(40)` | No | — | 1 | — |
| `expires_at` | `timestamptz` | No | — | 1 | — |
| `used_at` | `timestamptz` | Sí | — | 1 | — |
| `attempt_count` | `integer` | No | `0` | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |
| `challenge_id` | `uuid` | No | — | 2 | — |
| `invalidated_at` | `timestamptz` | Sí | — | 2 | — |

**Claves y restricciones:**

- `user_verification_codes_pkey`: `PRIMARY KEY (id)`
- `user_verification_codes_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_verification_codes_challenge_id_idx`: `USING btree (challenge_id)`
- `user_verification_codes_user_id_purpose_idx`: `USING btree (user_id, purpose)`

<a id="user_invitations"></a>

### user_invitations

Invitación de un solo uso. Se guarda solo el hash del token.

**Modelo Prisma:** `UserInvitation`. **Creada en:** [20261211140000_account_activation_and_session_policy](../../../backend/prisma/migrations/20261211140000_account_activation_and_session_policy/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 3 | — |
| `user_id` | `uuid` | No | — | 3 | — |
| `token_hash` | `text` | No | — | 3 | — |
| `expires_at` | `timestamptz` | No | — | 3 | — |
| `used_at` | `timestamptz` | Sí | — | 3 | — |
| `invalidated_at` | `timestamptz` | Sí | — | 3 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 3 | — |

**Claves y restricciones:**

- `user_invitations_pkey`: `PRIMARY KEY (id)`
- `user_invitations_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_invitations_token_hash_key`: único `USING btree (token_hash)`
- `user_invitations_user_id_created_at_idx`: `USING btree (user_id, created_at)`

<a id="platform_settings"></a>

### platform_settings

Parámetro de plataforma. El tiempo de inactividad no es un secreto.

**Modelo Prisma:** `PlatformSetting`. **Creada en:** [20261211140000_account_activation_and_session_policy](../../../backend/prisma/migrations/20261211140000_account_activation_and_session_policy/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 3 | — |
| `setting_key` | `varchar(100)` | No | — | 3 | — |
| `setting_value` | `jsonb` | No | — | 3 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 3 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 3 | — |

**Claves y restricciones:**

- `platform_settings_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `platform_settings_setting_key_key`: único `USING btree (setting_key)`

<a id="user_form_drafts"></a>

### user_form_drafts

Borrador de formulario asociado al usuario autenticado.

**Modelo Prisma:** `UserFormDraft`. **Creada en:** [20261219170000_customer_ops_and_form_drafts](../../../backend/prisma/migrations/20261219170000_customer_ops_and_form_drafts/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 29 | — |
| `user_id` | `uuid` | No | — | 29 | — |
| `form_key` | `varchar(40)` | No | — | 29 | — |
| `step` | `integer` | No | `0` | 29 | — |
| `payload` | `jsonb` | No | — | 29 | — |
| `status` | `varchar(20)` | No | `'OPEN'::character varying` | 29 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 29 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 29 | — |

**Claves y restricciones:**

- `user_form_drafts_pkey`: `PRIMARY KEY (id)`
- `user_form_drafts_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `user_form_drafts_user_id_form_key_key`: único `USING btree (user_id, form_key)`
- `user_form_drafts_user_id_status_idx`: `USING btree (user_id, status)`

<a id="audit_logs"></a>

### audit_logs

Registro de solo inserción. El trigger de la migración impide UPDATE y DELETE.

**Modelo Prisma:** `AuditLog`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `company_id` | `uuid` | Sí | — | 1 | — |
| `user_id` | `uuid` | Sí | — | 1 | — |
| `action` | `varchar(60)` | No | — | 1 | — |
| `entity_type` | `varchar(100)` | No | — | 1 | — |
| `entity_id` | `uuid` | Sí | — | 1 | — |
| `old_values` | `jsonb` | Sí | — | 1 | — |
| `new_values` | `jsonb` | Sí | — | 1 | — |
| `ip_address` | `inet` | Sí | — | 1 | — |
| `user_agent` | `text` | Sí | — | 1 | — |
| `correlation_id` | `uuid` | Sí | — | 1 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 1 | — |

**Claves y restricciones:**

- `audit_logs_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `audit_logs_pkey`: `PRIMARY KEY (id)`
- `audit_logs_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `audit_logs_company_id_created_at_idx`: `USING btree (company_id, created_at)`
- `audit_logs_created_at_idx`: `USING btree (created_at)`
- `audit_logs_user_id_created_at_idx`: `USING btree (user_id, created_at)`

<a id="outbox_events"></a>

### outbox_events

Eventos registrados para su publicación posterior.

**Modelo Prisma:** `OutboxEvent`. **Creada en:** [20261210120000_init_identity](../../../backend/prisma/migrations/20261210120000_init_identity/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 1 | — |
| `aggregate_type` | `varchar(100)` | No | — | 1 | — |
| `aggregate_id` | `uuid` | No | — | 1 | — |
| `event_type` | `varchar(120)` | No | — | 1 | — |
| `event_version` | `integer` | No | — | 1 | — |
| `payload` | `jsonb` | No | — | 1 | — |
| `occurred_at` | `timestamptz` | No | — | 1 | — |
| `published_at` | `timestamptz` | Sí | — | 1 | — |
| `attempt_count` | `integer` | No | `0` | 1 | — |
| `last_error` | `text` | Sí | — | 1 | — |

**Claves y restricciones:**

- `outbox_events_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `outbox_events_published_at_occurred_at_idx`: `USING btree (published_at, occurred_at)`

## 2. Personal y pagos de personal

<a id="employees"></a>

### employees

Trabajador de una empresa. Puede existir sin cuenta de acceso.

**Modelo Prisma:** `Employee`. **Creada en:** [20261211180000_employees](../../../backend/prisma/migrations/20261211180000_employees/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 4 | — |
| `company_id` | `uuid` | No | — | 4 | — |
| `user_id` | `uuid` | Sí | — | 4 | — |
| `document_type` | `varchar(20)` | No | — | 4 | — |
| `document_number` | `varchar(30)` | No | — | 4 | — |
| `first_name` | `varchar(100)` | No | — | 4 | — |
| `paternal_surname` | `varchar(80)` | No | `''::character varying` | 4 | — |
| `maternal_surname` | `varchar(80)` | No | `''::character varying` | 4 | — |
| `last_name` | `varchar(150)` | No | — | 4 | — |
| `birth_date` | `date` | Sí | — | 4 | — |
| `sex` | `varchar(20)` | Sí | — | 4 | — |
| `personal_email` | `varchar(254)` | Sí | — | 4 | — |
| `corporate_email` | `varchar(254)` | Sí | — | 4 | — |
| `personal_phone` | `varchar(30)` | Sí | — | 4 | — |
| `corporate_phone` | `varchar(30)` | Sí | — | 4 | — |
| `address` | `text` | Sí | — | 4 | — |
| `location_department` | `varchar(80)` | Sí | — | 4 | — |
| `location_province` | `varchar(80)` | Sí | — | 4 | — |
| `location_district` | `varchar(80)` | Sí | — | 4 | — |
| `tax_id` | `varchar(11)` | Sí | — | 4 | — |
| `job_title` | `varchar(120)` | No | — | 4 | — |
| `department` | `varchar(120)` | Sí | — | 4 | — |
| `employment_start_date` | `date` | Sí | — | 4 | — |
| `employment_type` | `varchar(40)` | Sí | — | 4 | — |
| `work_modality` | `varchar(40)` | Sí | — | 4 | — |
| `work_schedule` | `text` | Sí | — | 4 | — |
| `employment_status` | `varchar(30)` | No | `'ACTIVE'::character varying` | 4 | — |
| `photo_path` | `text` | Sí | — | 4 | — |
| `photo_file_name` | `varchar(255)` | Sí | — | 4 | — |
| `photo_mime_type` | `varchar(100)` | Sí | — | 4 | — |
| `photo_size_bytes` | `bigint` | Sí | — | 4 | — |
| `photo_updated_at` | `timestamptz` | Sí | — | 4 | — |
| `notes` | `text` | Sí | — | 4 | — |
| `created_by_user_id` | `uuid` | Sí | — | 4 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 4 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 4 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 4 | — |
| `deleted_at` | `timestamptz` | Sí | — | 4 | — |
| `work_start_time` | `time without time zone` | Sí | — | 5 | — |
| `work_end_time` | `time without time zone` | Sí | — | 5 | — |
| `night_shift` | `boolean` | No | `false` | 5 | — |
| `salary_amount` | `numeric(12,2)` | Sí | — | 5 | — |
| `salary_currency` | `varchar(3)` | Sí | — | 5 | — |
| `area_id` | `uuid` | Sí | — | 8 | — |
| `address_secondary` | `text` | Sí | — | 36 | — |
| `marker_color` | `varchar(7)` | No | `'#2877c7'::character varying` | 37 | — |

**Claves y restricciones:**

- `employees_area_fkey`: `FOREIGN KEY (area_id) REFERENCES company_areas(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `employees_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `employees_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `employees_document_type_check`: `CHECK (((document_type)::text = ANY ((ARRAY['DNI'::character varying, 'CE'::character varying])::text[])))`
- `employees_photo_size_check`: `CHECK (((photo_size_bytes IS NULL) OR (photo_size_bytes > 0)))`
- `employees_pkey`: `PRIMARY KEY (id)`
- `employees_salary_currency_check`: `CHECK (((salary_currency IS NULL) OR ((salary_currency)::text = ANY ((ARRAY['PEN'::character varying, 'USD'::character varying])::text[]))))`
- `employees_salary_pair_check`: `CHECK ((((salary_amount IS NULL) AND (salary_currency IS NULL)) OR ((salary_amount IS NOT NULL) AND (salary_currency IS NOT NULL) AND (salary_amount > (0)::numeric))))`
- `employees_schedule_pair_check`: `CHECK ((((work_start_time IS NULL) AND (work_end_time IS NULL)) OR ((work_start_time IS NOT NULL) AND (work_end_time IS NOT NULL))))`
- `employees_status_check`: `CHECK (((employment_status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'TERMINATED'::character varying])::text[])))`
- `employees_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `employees_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `employees_company_id_document_type_document_number_key`: único `USING btree (company_id, document_type, document_number)`
- `employees_company_id_employment_status_idx`: `USING btree (company_id, employment_status)`
- `employees_company_id_last_name_first_name_idx`: `USING btree (company_id, last_name, first_name)`
- `employees_user_id_key`: único `USING btree (user_id)`

<a id="company_areas"></a>

### company_areas

Área de trabajo propia de una empresa. El nombre se normaliza para evitar duplicados.

**Modelo Prisma:** `CompanyArea`. **Creada en:** [20261212170000_company_areas_and_work_schedules](../../../backend/prisma/migrations/20261212170000_company_areas_and_work_schedules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 8 | — |
| `company_id` | `uuid` | No | — | 8 | — |
| `name` | `varchar(120)` | No | — | 8 | — |
| `name_key` | `varchar(120)` | No | — | 8 | — |
| `code` | `varchar(40)` | Sí | — | 8 | — |
| `description` | `text` | Sí | — | 8 | — |
| `is_active` | `boolean` | No | `true` | 8 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 8 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 8 | — |

**Claves y restricciones:**

- `company_areas_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `company_areas_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `company_areas_company_name_key`: único `USING btree (company_id, name_key)`

<a id="employee_work_schedules"></a>

### employee_work_schedules

Horario vigente de un trabajador. work_schedule de employees queda como texto legado.

**Modelo Prisma:** `EmployeeWorkSchedule`. **Creada en:** [20261212170000_company_areas_and_work_schedules](../../../backend/prisma/migrations/20261212170000_company_areas_and_work_schedules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 8 | — |
| `employee_id` | `uuid` | No | — | 8 | — |
| `status` | `varchar(20)` | No | `'ACTIVE'::character varying` | 8 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 8 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 8 | — |

**Claves y restricciones:**

- `employee_work_schedules_employee_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `employee_work_schedules_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `employee_work_schedules_employee_idx`: `USING btree (employee_id, status)`

<a id="employee_work_schedule_days"></a>

### employee_work_schedule_days

Días que componen un horario laboral.

**Modelo Prisma:** `EmployeeWorkScheduleDay`. **Creada en:** [20261212170000_company_areas_and_work_schedules](../../../backend/prisma/migrations/20261212170000_company_areas_and_work_schedules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 8 | — |
| `schedule_id` | `uuid` | No | — | 8 | — |
| `weekday` | `integer` | No | — | 8 | — |
| `is_working_day` | `boolean` | No | — | 8 | — |
| `lunch_start` | `varchar(5)` | Sí | — | 8 | — |
| `lunch_end` | `varchar(5)` | Sí | — | 8 | — |

**Claves y restricciones:**

- `employee_work_schedule_days_pkey`: `PRIMARY KEY (id)`
- `employee_work_schedule_days_schedule_fkey`: `FOREIGN KEY (schedule_id) REFERENCES employee_work_schedules(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `employee_work_schedule_days_weekday_check`: `CHECK (((weekday >= 1) AND (weekday <= 7)))`

**Índices adicionales:**

- `employee_work_schedule_days_key`: único `USING btree (schedule_id, weekday)`

<a id="employee_work_schedule_shifts"></a>

### employee_work_schedule_shifts

Turnos de cada día del horario laboral.

**Modelo Prisma:** `EmployeeWorkScheduleShift`. **Creada en:** [20261212170000_company_areas_and_work_schedules](../../../backend/prisma/migrations/20261212170000_company_areas_and_work_schedules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 8 | — |
| `day_id` | `uuid` | No | — | 8 | — |
| `shift_number` | `integer` | No | — | 8 | — |
| `start_time` | `varchar(5)` | No | — | 8 | — |
| `end_time` | `varchar(5)` | No | — | 8 | — |

**Claves y restricciones:**

- `employee_work_schedule_shifts_day_fkey`: `FOREIGN KEY (day_id) REFERENCES employee_work_schedule_days(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `employee_work_schedule_shifts_number_check`: `CHECK ((shift_number = ANY (ARRAY[1, 2])))`
- `employee_work_schedule_shifts_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `employee_work_schedule_shifts_key`: único `USING btree (day_id, shift_number)`

<a id="employee_files"></a>

### employee_files

Archivo adjunto de la ficha de personal. Máximo cinco archivos vigentes por registro.

**Modelo Prisma:** `EmployeeFile`. **Creada en:** [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 36 | — |
| `employee_id` | `uuid` | No | — | 36 | — |
| `original_name` | `varchar(255)` | No | — | 36 | — |
| `stored_name` | `varchar(255)` | No | — | 36 | — |
| `mime_type` | `varchar(120)` | No | — | 36 | — |
| `size_bytes` | `integer` | No | — | 36 | — |
| `storage_path` | `text` | No | — | 36 | — |
| `uploaded_by_user_id` | `uuid` | No | — | 36 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 36 | — |
| `deleted_at` | `timestamptz` | Sí | — | 36 | — |

**Claves y restricciones:**

- `employee_files_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `employee_files_pkey`: `PRIMARY KEY (id)`
- `employee_files_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `employee_files_employee_id_deleted_at_idx`: `USING btree (employee_id, deleted_at)`

<a id="payroll_settlements"></a>

### payroll_settlements

Liquidación de pago de un trabajador en un periodo.

**Modelo Prisma:** `PayrollSettlement`. **Creada en:** [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 36 | — |
| `company_id` | `uuid` | No | — | 36 | — |
| `employee_id` | `uuid` | No | — | 36 | — |
| `code` | `varchar(40)` | No | — | 36 | — |
| `period_year` | `integer` | No | — | 36 | — |
| `period_month` | `integer` | No | — | 36 | — |
| `period_type` | `varchar(20)` | No | — | 36 | — |
| `period_half` | `varchar(20)` | Sí | — | 36 | — |
| `period_start` | `date` | No | — | 36 | — |
| `period_end` | `date` | No | — | 36 | — |
| `admission_date_snapshot` | `date` | Sí | — | 36 | — |
| `payment_date` | `date` | Sí | — | 36 | — |
| `paid_on` | `date` | Sí | — | 36 | — |
| `currency` | `varchar(3)` | No | — | 36 | — |
| `work_schedule_snapshot` | `text` | Sí | — | 36 | — |
| `daily_rate` | `numeric(12,2)` | Sí | — | 36 | — |
| `hourly_rate` | `numeric(12,2)` | Sí | — | 36 | — |
| `total_earnings` | `numeric(12,2)` | No | — | 36 | — |
| `total_deductions` | `numeric(12,2)` | No | — | 36 | — |
| `net_amount` | `numeric(12,2)` | No | — | 36 | — |
| `status` | `varchar(20)` | No | `'DRAFT'::character varying` | 36 | — |
| `observations` | `text` | Sí | — | 36 | — |
| `complementary` | `boolean` | No | `false` | 36 | — |
| `justification` | `text` | Sí | — | 36 | — |
| `employee_name_snapshot` | `varchar(260)` | No | — | 36 | — |
| `document_type_snapshot` | `varchar(20)` | No | — | 36 | — |
| `document_number_snapshot` | `varchar(30)` | No | — | 36 | — |
| `company_name_snapshot` | `varchar(200)` | No | — | 36 | — |
| `job_title_snapshot` | `varchar(120)` | No | — | 36 | — |
| `area_name_snapshot` | `varchar(120)` | Sí | — | 36 | — |
| `created_by_user_id` | `uuid` | No | — | 36 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 36 | — |
| `paid_by_user_id` | `uuid` | Sí | — | 36 | — |
| `paid_at` | `timestamptz` | Sí | — | 36 | — |
| `paid_note` | `text` | Sí | — | 36 | — |
| `voided_at` | `timestamptz` | Sí | — | 36 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 36 | — |
| `updated_at` | `timestamptz` | No | — | 36 | — |

**Claves y restricciones:**

- `payroll_settlements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `payroll_settlements_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `payroll_settlements_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `payroll_settlements_paid_by_user_id_fkey`: `FOREIGN KEY (paid_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `payroll_settlements_pkey`: `PRIMARY KEY (id)`
- `payroll_settlements_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `payroll_settlements_company_id_code_key`: único `USING btree (company_id, code)`
- `payroll_settlements_company_id_payment_date_idx`: `USING btree (company_id, payment_date)`
- `payroll_settlements_company_id_period_year_period_month_status_`: `USING btree (company_id, period_year, period_month, status)`
- `payroll_settlements_employee_id_period_year_period_month_idx`: `USING btree (employee_id, period_year, period_month)`

<a id="payroll_concepts"></a>

### payroll_concepts

Conceptos que componen una liquidación de personal.

**Modelo Prisma:** `PayrollConcept`. **Creada en:** [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 36 | — |
| `settlement_id` | `uuid` | No | — | 36 | — |
| `concept_type` | `varchar(20)` | No | — | 36 | — |
| `description` | `varchar(200)` | No | — | 36 | — |
| `quantity` | `numeric(12,2)` | Sí | — | 36 | — |
| `unit` | `varchar(40)` | Sí | — | 36 | — |
| `unit_amount` | `numeric(12,2)` | Sí | — | 36 | — |
| `line_amount` | `numeric(12,2)` | No | — | 36 | — |
| `sort_order` | `integer` | No | — | 36 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 36 | — |

**Claves y restricciones:**

- `payroll_concepts_pkey`: `PRIMARY KEY (id)`
- `payroll_concepts_settlement_id_fkey`: `FOREIGN KEY (settlement_id) REFERENCES payroll_settlements(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `payroll_concepts_settlement_id_concept_type_sort_order_idx`: `USING btree (settlement_id, concept_type, sort_order)`

<a id="cash_box_requests"></a>

### cash_box_requests

Solicitudes de caja chica.

**Modelo Prisma:** `CashBoxRequest`. **Creada en:** [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 36 | — |
| `company_id` | `uuid` | No | — | 36 | — |
| `request_number` | `varchar(40)` | No | — | 36 | — |
| `administrative_unit` | `varchar(200)` | No | — | 36 | — |
| `fund_responsible` | `varchar(200)` | No | — | 36 | — |
| `request_date` | `date` | No | — | 36 | — |
| `period_label` | `varchar(80)` | No | — | 36 | — |
| `request_description` | `varchar(300)` | No | — | 36 | — |
| `status` | `varchar(20)` | No | `'ISSUED'::character varying` | 36 | — |
| `total_amount` | `numeric(12,2)` | No | — | 36 | — |
| `created_by_user_id` | `uuid` | No | — | 36 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 36 | — |

**Claves y restricciones:**

- `cash_box_requests_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `cash_box_requests_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `cash_box_requests_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `cash_box_requests_company_id_request_date_idx`: `USING btree (company_id, request_date)`
- `cash_box_requests_company_id_request_number_key`: único `USING btree (company_id, request_number)`

<a id="cash_box_request_items"></a>

### cash_box_request_items

Detalle de una solicitud de caja chica.

**Modelo Prisma:** `CashBoxRequestItem`. **Creada en:** [20261222180000_personnel_payroll](../../../backend/prisma/migrations/20261222180000_personnel_payroll/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 36 | — |
| `cash_box_request_id` | `uuid` | No | — | 36 | — |
| `settlement_id` | `uuid` | Sí | — | 36 | — |
| `expense_type` | `varchar(120)` | No | — | 36 | — |
| `period_label` | `varchar(80)` | No | — | 36 | — |
| `detail` | `varchar(300)` | No | — | 36 | — |
| `document_number` | `varchar(40)` | Sí | — | 36 | — |
| `amount` | `numeric(12,2)` | No | — | 36 | — |
| `sort_order` | `integer` | No | — | 36 | — |

**Claves y restricciones:**

- `cash_box_request_items_cash_box_request_id_fkey`: `FOREIGN KEY (cash_box_request_id) REFERENCES cash_box_requests(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `cash_box_request_items_pkey`: `PRIMARY KEY (id)`
- `cash_box_request_items_settlement_id_fkey`: `FOREIGN KEY (settlement_id) REFERENCES payroll_settlements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `cash_box_request_items_cash_box_request_id_sort_order_idx`: `USING btree (cash_box_request_id, sort_order)`

## 3. Clientes, servicios y recordatorios

<a id="customers"></a>

### customers

Cliente doméstico o corporativo de una empresa.

**Modelo Prisma:** `Customer`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `customer_type` | `varchar(20)` | No | — | 7 | — |
| `code` | `varchar(40)` | No | — | 7 | — |
| `display_name` | `varchar(200)` | No | — | 7 | — |
| `document_type` | `varchar(10)` | No | — | 7 | — |
| `document_number` | `varchar(20)` | No | — | 7 | — |
| `email` | `varchar(254)` | No | — | 7 | — |
| `phone` | `varchar(30)` | Sí | — | 7 | — |
| `billing_address` | `text` | Sí | — | 7 | — |
| `installation_address` | `text` | Sí | — | 7 | — |
| `zone` | `varchar(80)` | Sí | — | 7 | — |
| `district` | `varchar(80)` | Sí | — | 7 | — |
| `province` | `varchar(80)` | Sí | — | 7 | — |
| `department` | `varchar(80)` | Sí | — | 7 | — |
| `latitude` | `numeric(9,6)` | Sí | — | 7 | — |
| `longitude` | `numeric(9,6)` | Sí | — | 7 | — |
| `notes` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `deleted_at` | `timestamptz` | Sí | — | 7 | — |
| `housing_image_path` | `text` | Sí | — | 9 | — |
| `housing_image_file_name` | `varchar(255)` | Sí | — | 9 | — |
| `housing_image_mime_type` | `varchar(100)` | Sí | — | 9 | — |
| `housing_image_size_bytes` | `bigint` | Sí | — | 9 | — |
| `housing_image_updated_at` | `timestamptz` | Sí | — | 9 | — |
| `given_names` | `varchar(120)` | Sí | — | 10 | — |
| `paternal_surname` | `varchar(80)` | Sí | — | 10 | — |
| `maternal_surname` | `varchar(80)` | Sí | — | 10 | — |
| `birth_date` | `date` | Sí | — | 10 | — |
| `sex` | `varchar(20)` | Sí | — | 10 | — |
| `trade_name` | `varchar(200)` | Sí | — | 10 | — |
| `sunat_condition` | `varchar(80)` | Sí | — | 10 | — |
| `sunat_status` | `varchar(80)` | Sí | — | 10 | — |
| `legal_representative_name` | `varchar(200)` | Sí | — | 10 | — |
| `legal_representative_document` | `varchar(20)` | Sí | — | 10 | — |
| `alternate_phone` | `varchar(30)` | Sí | — | 10 | — |
| `billing_reference` | `text` | Sí | — | 10 | — |
| `installation_reference` | `text` | Sí | — | 10 | — |
| `customer_kind` | `varchar(20)` | No | `'STANDARD'::character varying` | 12 | STANDARD = cliente ordinario; AGREEMENT = cliente/convenio (misma ficha, sin duplicar). |

**Claves y restricciones:**

- `customers_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customers_document_check`: `CHECK (((document_type)::text = ANY ((ARRAY['DNI'::character varying, 'RUC'::character varying, 'CE'::character varying])::text[])))`
- `customers_pkey`: `PRIMARY KEY (id)`
- `customers_type_check`: `CHECK (((customer_type)::text = ANY ((ARRAY['DOMESTIC'::character varying, 'CORPORATE'::character varying])::text[])))`

**Índices adicionales:**

- `customers_company_code_key`: único `USING btree (company_id, code)`
- `customers_company_document_key`: único `USING btree (company_id, document_type, document_number)`
- `customers_company_id_customer_kind_idx`: `USING btree (company_id, customer_kind)`
- `customers_company_type_idx`: `USING btree (company_id, customer_type, is_active)`

<a id="customer_contacts"></a>

### customer_contacts

Personas de contacto de un cliente.

**Modelo Prisma:** `CustomerContact`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `customer_id` | `uuid` | No | — | 7 | — |
| `name` | `varchar(150)` | No | — | 7 | — |
| `role` | `varchar(80)` | Sí | — | 7 | — |
| `email` | `varchar(254)` | Sí | — | 7 | — |
| `phone` | `varchar(30)` | Sí | — | 7 | — |
| `is_primary` | `boolean` | No | `false` | 7 | — |

**Claves y restricciones:**

- `customer_contacts_customer_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `customer_contacts_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `customer_contacts_customer_idx`: `USING btree (customer_id)`

<a id="customer_services"></a>

### customer_services

Servicio asociado a un cliente. Los datos comerciales son registrales, no un flujo de contratación.

**Modelo Prisma:** `CustomerService`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `customer_id` | `uuid` | No | — | 7 | — |
| `name` | `varchar(160)` | No | — | 7 | — |
| `service_type` | `varchar(80)` | Sí | — | 7 | — |
| `technology` | `varchar(80)` | Sí | — | 7 | — |
| `capacity` | `varchar(40)` | Sí | — | 7 | — |
| `capacity_unit` | `varchar(20)` | Sí | — | 7 | — |
| `plan_name` | `varchar(80)` | Sí | — | 7 | — |
| `node_name` | `varchar(120)` | Sí | — | 7 | — |
| `distribution_box` | `varchar(80)` | Sí | — | 7 | — |
| `agreement` | `varchar(120)` | Sí | — | 7 | — |
| `currency` | `varchar(3)` | Sí | — | 7 | — |
| `installation_price` | `numeric(12,2)` | Sí | — | 7 | — |
| `rent_price` | `numeric(12,2)` | Sí | — | 7 | — |
| `contract_document_type` | `varchar(40)` | Sí | — | 7 | — |
| `contract_number` | `varchar(60)` | Sí | — | 7 | — |
| `contract_date` | `date` | Sí | — | 7 | — |
| `service_order_reference` | `varchar(60)` | Sí | — | 7 | — |
| `service_order_date` | `date` | Sí | — | 7 | — |
| `valid_from` | `date` | Sí | — | 7 | — |
| `valid_until` | `date` | Sí | — | 7 | — |
| `activated_on` | `date` | Sí | — | 7 | — |
| `deactivated_on` | `date` | Sí | — | 7 | — |
| `recorded_status` | `varchar(40)` | Sí | — | 7 | — |
| `installation_business_days` | `integer` | Sí | — | 7 | — |
| `equipment_delivery_mode` | `varchar(40)` | Sí | — | 7 | — |
| `equipment_description` | `text` | Sí | — | 7 | — |
| `equipment_ip` | `varchar(45)` | Sí | — | 7 | — |
| `equipment_secret_cipher` | `text` | Sí | — | 7 | — |
| `remittance_reference` | `varchar(60)` | Sí | — | 7 | — |
| `record_reference` | `varchar(60)` | Sí | — | 7 | — |
| `observations` | `text` | Sí | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `plan_id` | `uuid` | Sí | — | 12 | — |
| `technician_name` | `varchar(150)` | Sí | — | 14 | — |
| `iptv_note` | `varchar(500)` | Sí | — | 14 | — |
| `equipment_pickup_status` | `varchar(40)` | Sí | — | 14 | — |
| `validity_amount` | `integer` | Sí | — | 14 | — |
| `validity_unit` | `varchar(10)` | Sí | — | 14 | — |
| `technician_employee_id` | `uuid` | Sí | — | 29 | — |
| `node_id` | `uuid` | Sí | — | 29 | — |
| `iptv_enabled` | `boolean` | No | `false` | 29 | — |
| `valid_until_manual` | `boolean` | No | `false` | 31 | — |
| `open_ended_validity` | `boolean` | No | `false` | 31 | — |
| `requires_equipment` | `boolean` | No | `true` | 31 | — |

**Claves y restricciones:**

- `customer_services_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_services_currency_check`: `CHECK (((currency IS NULL) OR ((currency)::text = ANY ((ARRAY['PEN'::character varying, 'USD'::character varying])::text[]))))`
- `customer_services_customer_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_services_node_id_fkey`: `FOREIGN KEY (node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_services_pkey`: `PRIMARY KEY (id)`
- `customer_services_plan_id_fkey`: `FOREIGN KEY (plan_id) REFERENCES service_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_services_prices_check`: `CHECK ((((installation_price IS NULL) OR (installation_price >= (0)::numeric)) AND ((rent_price IS NULL) OR (rent_price >= (0)::numeric)) AND ((installation_business_days IS NULL) OR (installation_business_days >= 0))))`
- `customer_services_technician_employee_id_fkey`: `FOREIGN KEY (technician_employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `customer_services_company_customer_idx`: `USING btree (company_id, customer_id)`
- `customer_services_node_id_idx`: `USING btree (node_id)`
- `customer_services_plan_id_idx`: `USING btree (plan_id)`
- `customer_services_technician_employee_id_idx`: `USING btree (technician_employee_id)`

<a id="service_changes"></a>

### service_changes

Historial de cambios de los servicios de clientes.

**Modelo Prisma:** `ServiceChange`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `service_id` | `uuid` | No | — | 7 | — |
| `field` | `varchar(60)` | No | — | 7 | — |
| `previous_value` | `text` | Sí | — | 7 | — |
| `next_value` | `text` | Sí | — | 7 | — |
| `changed_by_user_id` | `uuid` | No | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `service_changes_pkey`: `PRIMARY KEY (id)`
- `service_changes_service_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `service_changes_service_idx`: `USING btree (service_id, created_at)`

<a id="customer_service_equipment"></a>

### customer_service_equipment

Asignación de un equipo de inventario a un servicio contratado.

**Modelo Prisma:** `CustomerServiceEquipment`. **Creada en:** [20261222110000_customer_service_equipment](../../../backend/prisma/migrations/20261222110000_customer_service_equipment/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 31 | — |
| `company_id` | `uuid` | No | — | 31 | — |
| `service_id` | `uuid` | No | — | 31 | — |
| `product_id` | `uuid` | No | — | 31 | — |
| `warehouse_id` | `uuid` | Sí | — | 31 | — |
| `serial_number` | `varchar(80)` | Sí | — | 31 | — |
| `assigned_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 31 | — |
| `status` | `varchar(20)` | No | `'ASSIGNED'::character varying` | 31 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 31 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 31 | — |

**Claves y restricciones:**

- `customer_service_equipment_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_service_equipment_pkey`: `PRIMARY KEY (id)`
- `customer_service_equipment_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_service_equipment_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `customer_service_equipment_warehouse_id_fkey`: `FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `customer_service_equipment_company_id_idx`: `USING btree (company_id)`
- `customer_service_equipment_product_id_status_idx`: `USING btree (product_id, status)`
- `customer_service_equipment_service_id_status_idx`: `USING btree (service_id, status)`

<a id="whatsapp_sessions"></a>

### whatsapp_sessions

Sesión de WhatsApp vinculada mediante Baileys. El frontend solo consulta estado e identificador.

**Modelo Prisma:** `WhatsAppSession`. **Creada en:** [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 32 | — |
| `company_id` | `uuid` | No | — | 32 | — |
| `label` | `varchar(120)` | No | — | 32 | — |
| `session_name` | `varchar(80)` | No | — | 32 | — |
| `phone_e164` | `varchar(20)` | Sí | — | 32 | — |
| `status` | `varchar(20)` | No | `'DISCONNECTED'::character varying` | 32 | — |
| `last_error` | `text` | Sí | — | 32 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |

**Claves y restricciones:**

- `whatsapp_sessions_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `whatsapp_sessions_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `whatsapp_sessions_company_id_session_name_key`: único `USING btree (company_id, session_name)`
- `whatsapp_sessions_company_id_status_idx`: `USING btree (company_id, status)`

<a id="customer_reminder_rules"></a>

### customer_reminder_rules

Regla de recordatorio automático de clientes por WhatsApp.

**Modelo Prisma:** `CustomerReminderRule`. **Creada en:** [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 32 | — |
| `company_id` | `uuid` | No | — | 32 | — |
| `name` | `varchar(120)` | No | — | 32 | — |
| `description` | `varchar(240)` | Sí | — | 32 | — |
| `event_code` | `varchar(40)` | No | — | 32 | — |
| `status` | `varchar(20)` | No | `'ACTIVE'::character varying` | 32 | — |
| `whatsapp_session_id` | `uuid` | No | — | 32 | — |
| `recipient_mode` | `varchar(20)` | No | — | 32 | — |
| `audience_type` | `varchar(20)` | Sí | — | 32 | — |
| `audience_filters` | `jsonb` | No | `'{}'::jsonb` | 32 | — |
| `message_body` | `text` | No | — | 32 | — |
| `created_by_user_id` | `uuid` | No | — | 32 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 32 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |
| `deleted_at` | `timestamptz` | Sí | — | 32 | — |

**Claves y restricciones:**

- `customer_reminder_rules_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_rules_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_rules_pkey`: `PRIMARY KEY (id)`
- `customer_reminder_rules_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_rules_whatsapp_session_id_fkey`: `FOREIGN KEY (whatsapp_session_id) REFERENCES whatsapp_sessions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `customer_reminder_rules_company_id_status_deleted_at_idx`: `USING btree (company_id, status, deleted_at)`
- `customer_reminder_rules_whatsapp_session_id_idx`: `USING btree (whatsapp_session_id)`

<a id="customer_reminder_moments"></a>

### customer_reminder_moments

Momentos de envío de una regla de recordatorio.

**Modelo Prisma:** `CustomerReminderMoment`. **Creada en:** [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 32 | — |
| `rule_id` | `uuid` | No | — | 32 | — |
| `sequence` | `integer` | No | — | 32 | — |
| `amount` | `integer` | No | — | 32 | — |
| `unit` | `varchar(10)` | No | — | 32 | — |
| `direction` | `varchar(10)` | No | — | 32 | — |

**Claves y restricciones:**

- `customer_reminder_moments_pkey`: `PRIMARY KEY (id)`
- `customer_reminder_moments_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `customer_reminder_moments_rule_id_amount_unit_direction_key`: único `USING btree (rule_id, amount, unit, direction)`
- `customer_reminder_moments_rule_id_sequence_key`: único `USING btree (rule_id, sequence)`

<a id="customer_reminder_recipients"></a>

### customer_reminder_recipients

Destinatarios de recordatorios de clientes.

**Modelo Prisma:** `CustomerReminderRecipient`. **Creada en:** [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `rule_id` | `uuid` | No | — | 32 | — |
| `customer_id` | `uuid` | No | — | 32 | — |

**Claves y restricciones:**

- `customer_reminder_recipients_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_recipients_pkey`: `PRIMARY KEY (rule_id, customer_id)`
- `customer_reminder_recipients_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `customer_reminder_recipients_customer_id_idx`: `USING btree (customer_id)`

<a id="customer_reminder_dispatches"></a>

### customer_reminder_dispatches

Historial de envíos de recordatorios de clientes.

**Modelo Prisma:** `CustomerReminderDispatch`. **Creada en:** [20261222150000_customer_reminders](../../../backend/prisma/migrations/20261222150000_customer_reminders/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 32 | — |
| `company_id` | `uuid` | No | — | 32 | — |
| `rule_id` | `uuid` | No | — | 32 | — |
| `moment_id` | `uuid` | Sí | — | 32 | — |
| `customer_id` | `uuid` | No | — | 32 | — |
| `whatsapp_session_id` | `uuid` | No | — | 32 | — |
| `source_type` | `varchar(40)` | No | — | 32 | — |
| `source_id` | `uuid` | No | — | 32 | — |
| `event_date` | `date` | No | — | 32 | — |
| `scheduled_at` | `timestamptz` | No | — | 32 | — |
| `next_attempt_at` | `timestamptz` | Sí | — | 32 | — |
| `status` | `varchar(20)` | No | `'PENDING'::character varying` | 32 | — |
| `skip_reason` | `varchar(80)` | Sí | — | 32 | — |
| `error_message` | `text` | Sí | — | 32 | — |
| `provider_response` | `text` | Sí | — | 32 | — |
| `attempts` | `integer` | No | `0` | 32 | — |
| `sent_at` | `timestamptz` | Sí | — | 32 | — |
| `idempotency_key` | `varchar(180)` | No | — | 32 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 32 | — |

**Claves y restricciones:**

- `customer_reminder_dispatches_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_dispatches_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_dispatches_moment_id_fkey`: `FOREIGN KEY (moment_id) REFERENCES customer_reminder_moments(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- `customer_reminder_dispatches_pkey`: `PRIMARY KEY (id)`
- `customer_reminder_dispatches_rule_id_fkey`: `FOREIGN KEY (rule_id) REFERENCES customer_reminder_rules(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `customer_reminder_dispatches_whatsapp_session_id_fkey`: `FOREIGN KEY (whatsapp_session_id) REFERENCES whatsapp_sessions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `customer_reminder_dispatches_company_id_sent_at_idx`: `USING btree (company_id, sent_at)`
- `customer_reminder_dispatches_idempotency_key_key`: único `USING btree (idempotency_key)`
- `customer_reminder_dispatches_rule_id_status_idx`: `USING btree (rule_id, status)`
- `customer_reminder_dispatches_status_scheduled_at_idx`: `USING btree (status, scheduled_at)`

## 4. Catálogo de servicios y contratos

<a id="service_types"></a>

### service_types

Tipo de servicio administrable. Sin catálogo inventado; se carga por negocio.

**Modelo Prisma:** `ServiceType`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `code` | `varchar(40)` | No | — | 12 | — |
| `name` | `varchar(120)` | No | — | 12 | — |
| `description` | `text` | Sí | — | 12 | — |
| `is_active` | `boolean` | No | `true` | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |
| `category` | `varchar(80)` | Sí | — | 34 | — |
| `created_by_user_id` | `uuid` | Sí | — | 34 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 34 | — |
| `deleted_at` | `timestamptz` | Sí | — | 34 | — |

**Claves y restricciones:**

- `service_types_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `service_types_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `service_types_company_id_code_key`: único `USING btree (company_id, code)`
- `service_types_company_id_deleted_at_idx`: `USING btree (company_id, deleted_at)`
- `service_types_company_id_is_active_idx`: `USING btree (company_id, is_active)`

<a id="service_plans"></a>

### service_plans

Plan comercial reutilizable. No es el servicio contratado del cliente.

**Modelo Prisma:** `ServicePlan`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `service_type_id` | `uuid` | Sí | — | 12 | — |
| `code` | `varchar(40)` | No | — | 12 | — |
| `name` | `varchar(120)` | No | — | 12 | — |
| `description` | `text` | Sí | — | 12 | — |
| `capacity` | `varchar(40)` | Sí | — | 12 | — |
| `capacity_unit` | `varchar(20)` | Sí | — | 12 | — |
| `currency` | `varchar(3)` | Sí | — | 12 | — |
| `installation_price` | `numeric(12,2)` | Sí | — | 12 | — |
| `rent_price` | `numeric(12,2)` | Sí | — | 12 | — |
| `is_active` | `boolean` | No | `true` | 12 | — |
| `valid_from` | `date` | Sí | — | 12 | — |
| `valid_until` | `date` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |
| `segment` | `varchar(20)` | Sí | — | 34 | — |
| `technology` | `varchar(80)` | Sí | — | 34 | — |
| `billing_period` | `varchar(20)` | Sí | — | 34 | — |
| `created_by_user_id` | `uuid` | Sí | — | 34 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 34 | — |
| `deleted_at` | `timestamptz` | Sí | — | 34 | — |

**Claves y restricciones:**

- `service_plans_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `service_plans_pkey`: `PRIMARY KEY (id)`
- `service_plans_service_type_id_fkey`: `FOREIGN KEY (service_type_id) REFERENCES service_types(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `service_plans_company_id_code_key`: único `USING btree (company_id, code)`
- `service_plans_company_id_deleted_at_idx`: `USING btree (company_id, deleted_at)`
- `service_plans_company_id_is_active_idx`: `USING btree (company_id, is_active)`
- `service_plans_service_type_id_idx`: `USING btree (service_type_id)`

<a id="commercial_agreements"></a>

### commercial_agreements

Convenio/acuerdo comercial o de infraestructura. Vinculado a cliente sin duplicar ficha.

**Modelo Prisma:** `CommercialAgreement`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `customer_id` | `uuid` | Sí | — | 12 | — |
| `code` | `varchar(40)` | No | — | 12 | — |
| `name` | `varchar(160)` | No | — | 12 | — |
| `agreement_type` | `varchar(80)` | Sí | — | 12 | — |
| `description` | `text` | Sí | — | 12 | — |
| `location_label` | `varchar(200)` | Sí | — | 12 | — |
| `node_label` | `varchar(120)` | Sí | — | 12 | — |
| `status` | `varchar(40)` | No | `'ACTIVE'::character varying` | 12 | — |
| `starts_on` | `date` | Sí | — | 12 | — |
| `ends_on` | `date` | Sí | — | 12 | — |
| `responsible` | `varchar(150)` | Sí | — | 12 | — |
| `conditions` | `text` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |

**Claves y restricciones:**

- `commercial_agreements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_agreements_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_agreements_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `commercial_agreements_company_id_code_key`: único `USING btree (company_id, code)`
- `commercial_agreements_company_id_status_idx`: `USING btree (company_id, status)`

<a id="service_contracts"></a>

### service_contracts

Contrato estructurado. Fase 1 no almacena archivos adjuntos.

**Modelo Prisma:** `ServiceContract`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `customer_id` | `uuid` | No | — | 12 | — |
| `code` | `varchar(60)` | No | — | 12 | — |
| `modality` | `varchar(40)` | No | — | 12 | — |
| `status` | `varchar(40)` | No | `'DRAFT'::character varying` | 12 | — |
| `signed_on` | `date` | Sí | — | 12 | — |
| `starts_on` | `date` | Sí | — | 12 | — |
| `ends_on` | `date` | Sí | — | 12 | — |
| `currency` | `varchar(3)` | Sí | — | 12 | — |
| `amount` | `numeric(14,2)` | Sí | — | 12 | — |
| `payment_terms` | `text` | Sí | — | 12 | — |
| `exchange_rate` | `numeric(12,6)` | Sí | — | 12 | — |
| `internal_responsible` | `varchar(150)` | Sí | — | 12 | — |
| `presentation_note` | `text` | Sí | — | 12 | — |
| `requirements_note` | `text` | Sí | — | 12 | — |
| `economic_proposal_note` | `text` | Sí | — | 12 | — |
| `installation_business_days` | `integer` | Sí | — | 12 | — |
| `deadline_starts_on` | `date` | Sí | — | 12 | — |
| `deadline_target_on` | `date` | Sí | — | 12 | — |
| `corporate_flow` | `varchar(40)` | Sí | — | 12 | — |
| `observations` | `text` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |

**Claves y restricciones:**

- `service_contracts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `service_contracts_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `service_contracts_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `service_contracts_company_id_code_key`: único `USING btree (company_id, code)`
- `service_contracts_company_id_status_modality_idx`: `USING btree (company_id, status, modality)`
- `service_contracts_customer_id_idx`: `USING btree (customer_id)`

<a id="contract_stage_entries"></a>

### contract_stage_entries

Registro de etapas de un contrato de servicio.

**Modelo Prisma:** `ContractStageEntry`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `contract_id` | `uuid` | No | — | 12 | — |
| `name` | `varchar(120)` | No | — | 12 | — |
| `stage_type` | `varchar(80)` | Sí | — | 12 | — |
| `occurred_on` | `date` | Sí | — | 12 | — |
| `responsible` | `varchar(150)` | Sí | — | 12 | — |
| `status` | `varchar(40)` | No | `'PENDING'::character varying` | 12 | — |
| `result` | `text` | Sí | — | 12 | — |
| `sort_order` | `integer` | No | `0` | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |

**Claves y restricciones:**

- `contract_stage_entries_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_stage_entries_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `contract_stage_entries_contract_id_sort_order_idx`: `USING btree (contract_id, sort_order)`

<a id="contract_modifications"></a>

### contract_modifications

Modificaciones de contratos de servicio.

**Modelo Prisma:** `ContractModification`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `contract_id` | `uuid` | No | — | 12 | — |
| `field` | `varchar(80)` | No | — | 12 | — |
| `previous_value` | `text` | Sí | — | 12 | — |
| `next_value` | `text` | Sí | — | 12 | — |
| `effective_on` | `date` | Sí | — | 12 | — |
| `reason` | `text` | Sí | — | 12 | — |
| `changed_by_user_id` | `uuid` | No | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |

**Claves y restricciones:**

- `contract_modifications_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_modifications_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `contract_modifications_contract_id_created_at_idx`: `USING btree (contract_id, created_at)`

<a id="contract_service_links"></a>

### contract_service_links

Vinculación entre contratos y servicios de clientes.

**Modelo Prisma:** `ContractServiceLink`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `contract_id` | `uuid` | No | — | 12 | — |
| `service_id` | `uuid` | No | — | 12 | — |

**Claves y restricciones:**

- `contract_service_links_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_service_links_pkey`: `PRIMARY KEY (id)`
- `contract_service_links_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `contract_service_links_contract_id_service_id_key`: único `USING btree (contract_id, service_id)`

<a id="flow_templates"></a>

### flow_templates

Plantilla reutilizable de flujo contractual (sin empresa obligatoria).

**Modelo Prisma:** `FlowTemplate`. **Creada en:** [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 16 | — |
| `name` | `varchar(160)` | No | — | 16 | — |
| `description` | `text` | Sí | — | 16 | — |
| `flow_type` | `varchar(40)` | No | — | 16 | — |
| `status` | `varchar(40)` | No | `'DRAFT'::character varying` | 16 | — |
| `current_version` | `integer` | No | `0` | 16 | — |
| `created_by_user_id` | `uuid` | No | — | 16 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `deleted_at` | `timestamptz` | Sí | — | 16 | — |

**Claves y restricciones:**

- `flow_templates_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `flow_templates_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `flow_templates_deleted_at_updated_at_idx`: `USING btree (deleted_at, updated_at)`
- `flow_templates_status_flow_type_idx`: `USING btree (status, flow_type)`

<a id="flow_template_versions"></a>

### flow_template_versions

Versiones de las plantillas de flujo contractual.

**Modelo Prisma:** `FlowTemplateVersion`. **Creada en:** [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 16 | — |
| `template_id` | `uuid` | No | — | 16 | — |
| `version_number` | `integer` | No | — | 16 | — |
| `status` | `varchar(40)` | No | `'DRAFT'::character varying` | 16 | — |
| `published_by_user_id` | `uuid` | Sí | — | 16 | — |
| `published_at` | `timestamptz` | Sí | — | 16 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |

**Claves y restricciones:**

- `flow_template_versions_pkey`: `PRIMARY KEY (id)`
- `flow_template_versions_published_by_user_id_fkey`: `FOREIGN KEY (published_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `flow_template_versions_template_id_fkey`: `FOREIGN KEY (template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `flow_template_versions_template_id_status_idx`: `USING btree (template_id, status)`
- `flow_template_versions_template_id_version_number_key`: único `USING btree (template_id, version_number)`

<a id="flow_stages"></a>

### flow_stages

Etapas definidas en una versión de plantilla.

**Modelo Prisma:** `FlowStage`. **Creada en:** [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 16 | — |
| `template_version_id` | `uuid` | No | — | 16 | — |
| `name` | `varchar(160)` | No | — | 16 | — |
| `description` | `text` | Sí | — | 16 | — |
| `default_responsible_role` | `varchar(80)` | Sí | — | 16 | — |
| `position` | `integer` | No | — | 16 | — |
| `advance_rule` | `varchar(40)` | No | `'ALL_REQUIREMENTS'::character varying` | 16 | — |
| `approval_mode` | `varchar(40)` | Sí | — | 16 | — |
| `published_status` | `varchar(40)` | No | `'DRAFT'::character varying` | 16 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |

**Claves y restricciones:**

- `flow_stages_pkey`: `PRIMARY KEY (id)`
- `flow_stages_template_version_id_fkey`: `FOREIGN KEY (template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `flow_stages_template_version_id_position_idx`: `USING btree (template_version_id, "position")`

<a id="flow_stage_blocks"></a>

### flow_stage_blocks

Bloques que componen una etapa de plantilla.

**Modelo Prisma:** `FlowStageBlock`. **Creada en:** [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 16 | — |
| `stage_id` | `uuid` | No | — | 16 | — |
| `block_type` | `varchar(40)` | No | — | 16 | — |
| `title` | `varchar(160)` | Sí | — | 16 | — |
| `position` | `integer` | No | — | 16 | — |
| `configuration` | `jsonb` | No | `'{}'::jsonb` | 16 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |

**Claves y restricciones:**

- `flow_stage_blocks_pkey`: `PRIMARY KEY (id)`
- `flow_stage_blocks_stage_id_fkey`: `FOREIGN KEY (stage_id) REFERENCES flow_stages(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `flow_stage_blocks_stage_id_position_idx`: `USING btree (stage_id, "position")`

<a id="commercial_contracts"></a>

### commercial_contracts

Registro comercial de contratos, adendas y órdenes de servicio.

**Modelo Prisma:** `CommercialContract`. **Creada en:** [20261215180000_commercial_contracts_flow_templates](../../../backend/prisma/migrations/20261215180000_commercial_contracts_flow_templates/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 16 | — |
| `company_id` | `uuid` | No | — | 16 | — |
| `contract_number` | `varchar(80)` | No | — | 16 | — |
| `registration_date` | `date` | No | — | 16 | — |
| `document_type` | `varchar(40)` | No | — | 16 | — |
| `service_order_number` | `varchar(80)` | Sí | — | 16 | — |
| `status` | `varchar(40)` | No | `'ACTIVE'::character varying` | 16 | — |
| `counterparty_name` | `varchar(200)` | Sí | — | 16 | — |
| `object_description` | `text` | Sí | — | 16 | — |
| `amount` | `numeric(14,2)` | Sí | — | 16 | — |
| `currency` | `varchar(3)` | Sí | — | 16 | — |
| `internal_owner_label` | `varchar(150)` | Sí | — | 16 | — |
| `effective_start_date` | `date` | Sí | — | 16 | — |
| `expiration_date` | `date` | Sí | — | 16 | — |
| `document_references` | `text` | Sí | — | 16 | — |
| `internal_notes` | `text` | Sí | — | 16 | — |
| `flow_template_id` | `uuid` | Sí | — | 16 | — |
| `flow_template_version_id` | `uuid` | Sí | — | 16 | — |
| `flow_linked_at` | `timestamptz` | Sí | — | 16 | — |
| `flow_linked_by_user_id` | `uuid` | Sí | — | 16 | — |
| `created_by_user_id` | `uuid` | No | — | 16 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 16 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 16 | — |
| `deleted_at` | `timestamptz` | Sí | — | 16 | — |

**Claves y restricciones:**

- `commercial_contracts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_contracts_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_contracts_flow_linked_by_user_id_fkey`: `FOREIGN KEY (flow_linked_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_contracts_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_contracts_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `commercial_contracts_pkey`: `PRIMARY KEY (id)`
- `commercial_contracts_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `commercial_contracts_company_id_contract_number_key`: único `USING btree (company_id, contract_number)`
- `commercial_contracts_company_id_status_document_type_idx`: `USING btree (company_id, status, document_type)`
- `commercial_contracts_deleted_at_created_at_idx`: `USING btree (deleted_at, created_at)`
- `commercial_contracts_expiration_date_idx`: `USING btree (expiration_date)`
- `commercial_contracts_flow_template_id_idx`: `USING btree (flow_template_id)`

<a id="commercial_contract_files"></a>

### commercial_contract_files

Archivos adjuntos de contratos comerciales.

**Modelo Prisma:** `CommercialContractFile`. **Creada en:** [20261222170000_contract_files_and_processes](../../../backend/prisma/migrations/20261222170000_contract_files_and_processes/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 35 | — |
| `contract_id` | `uuid` | No | — | 35 | — |
| `original_name` | `varchar(255)` | No | — | 35 | — |
| `stored_name` | `varchar(255)` | No | — | 35 | — |
| `mime_type` | `varchar(120)` | No | — | 35 | — |
| `size_bytes` | `integer` | No | — | 35 | — |
| `storage_path` | `text` | No | — | 35 | — |
| `uploaded_by_user_id` | `uuid` | No | — | 35 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 35 | — |
| `deleted_at` | `timestamptz` | Sí | — | 35 | — |

**Claves y restricciones:**

- `commercial_contract_files_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES commercial_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `commercial_contract_files_pkey`: `PRIMARY KEY (id)`
- `commercial_contract_files_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `commercial_contract_files_contract_id_deleted_at_idx`: `USING btree (contract_id, deleted_at)`

<a id="contractual_processes"></a>

### contractual_processes

Proceso precontractual. No es un contrato formal.

**Modelo Prisma:** `ContractualProcess`. **Creada en:** [20261222170000_contract_files_and_processes](../../../backend/prisma/migrations/20261222170000_contract_files_and_processes/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 35 | — |
| `company_id` | `uuid` | No | — | 35 | — |
| `code` | `varchar(40)` | No | — | 35 | — |
| `record_status` | `varchar(40)` | No | `'OPEN'::character varying` | 35 | — |
| `counterparty_type` | `varchar(40)` | No | — | 35 | — |
| `counterparty_name` | `varchar(200)` | No | — | 35 | — |
| `document_number` | `varchar(20)` | No | — | 35 | — |
| `contact_name` | `varchar(150)` | Sí | — | 35 | — |
| `contact_email` | `varchar(254)` | Sí | — | 35 | — |
| `contact_phone` | `varchar(40)` | Sí | — | 35 | — |
| `object_description` | `varchar(400)` | No | — | 35 | — |
| `initial_notes` | `text` | Sí | — | 35 | — |
| `priority` | `varchar(20)` | No | `'NORMAL'::character varying` | 35 | — |
| `start_date` | `date` | No | — | 35 | — |
| `flow_template_id` | `uuid` | No | — | 35 | — |
| `flow_template_version_id` | `uuid` | No | — | 35 | — |
| `flow_linked_at` | `timestamptz` | No | — | 35 | — |
| `flow_status_at_link` | `varchar(40)` | No | — | 35 | — |
| `current_owner_label` | `varchar(150)` | Sí | — | 35 | — |
| `created_by_user_id` | `uuid` | No | — | 35 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 35 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 35 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 35 | — |
| `deleted_at` | `timestamptz` | Sí | — | 35 | — |

**Claves y restricciones:**

- `contractual_processes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contractual_processes_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contractual_processes_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contractual_processes_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contractual_processes_pkey`: `PRIMARY KEY (id)`
- `contractual_processes_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `contractual_processes_code_key`: único `USING btree (code)`
- `contractual_processes_company_id_record_status_idx`: `USING btree (company_id, record_status)`
- `contractual_processes_deleted_at_created_at_idx`: `USING btree (deleted_at, created_at)`
- `contractual_processes_flow_template_id_idx`: `USING btree (flow_template_id)`

<a id="contractual_process_owners"></a>

### contractual_process_owners

Responsables de procesos precontractuales.

**Modelo Prisma:** `ContractualProcessOwner`. **Creada en:** [20261222170000_contract_files_and_processes](../../../backend/prisma/migrations/20261222170000_contract_files_and_processes/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 35 | — |
| `process_id` | `uuid` | No | — | 35 | — |
| `employee_id` | `uuid` | No | — | 35 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 35 | — |

**Claves y restricciones:**

- `contractual_process_owners_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contractual_process_owners_pkey`: `PRIMARY KEY (id)`
- `contractual_process_owners_process_id_fkey`: `FOREIGN KEY (process_id) REFERENCES contractual_processes(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `contractual_process_owners_employee_id_idx`: `USING btree (employee_id)`
- `contractual_process_owners_process_id_employee_id_key`: único `USING btree (process_id, employee_id)`

<a id="contract_flow_instances"></a>

### contract_flow_instances

Instancia operativa del flujo vinculada a un contrato o a un proceso precontractual.

**Modelo Prisma:** `ContractFlowInstance`. **Creada en:** [20261215200000_contract_flow_instances](../../../backend/prisma/migrations/20261215200000_contract_flow_instances/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 17 | — |
| `contract_id` | `uuid` | Sí | — | 17 | — |
| `flow_template_id` | `uuid` | No | — | 17 | — |
| `flow_template_version_id` | `uuid` | No | — | 17 | — |
| `status` | `varchar(40)` | No | `'IN_PROGRESS'::character varying` | 17 | — |
| `started_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |
| `completed_at` | `timestamptz` | Sí | — | 17 | — |
| `created_by_user_id` | `uuid` | No | — | 17 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |
| `process_id` | `uuid` | Sí | — | 35 | — |

**Claves y restricciones:**

- `contract_flow_instances_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES commercial_contracts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_flow_instances_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contract_flow_instances_flow_template_id_fkey`: `FOREIGN KEY (flow_template_id) REFERENCES flow_templates(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contract_flow_instances_flow_template_version_id_fkey`: `FOREIGN KEY (flow_template_version_id) REFERENCES flow_template_versions(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contract_flow_instances_owner_chk`: `CHECK ((((contract_id IS NOT NULL) AND (process_id IS NULL)) OR ((contract_id IS NULL) AND (process_id IS NOT NULL))))`
- `contract_flow_instances_pkey`: `PRIMARY KEY (id)`
- `contract_flow_instances_process_id_fkey`: `FOREIGN KEY (process_id) REFERENCES contractual_processes(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `contract_flow_instances_contract_id_key`: único `USING btree (contract_id)`
- `contract_flow_instances_flow_template_id_idx`: `USING btree (flow_template_id)`
- `contract_flow_instances_process_id_key`: único `USING btree (process_id)`
- `contract_flow_instances_status_idx`: `USING btree (status)`

<a id="contract_flow_stages"></a>

### contract_flow_stages

Etapas de una instancia de flujo contractual.

**Modelo Prisma:** `ContractFlowStage`. **Creada en:** [20261215200000_contract_flow_instances](../../../backend/prisma/migrations/20261215200000_contract_flow_instances/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 17 | — |
| `instance_id` | `uuid` | No | — | 17 | — |
| `source_template_stage_id` | `uuid` | Sí | — | 17 | — |
| `sequence` | `integer` | No | — | 17 | — |
| `name` | `varchar(160)` | No | — | 17 | — |
| `description` | `text` | Sí | — | 17 | — |
| `default_responsible_role` | `varchar(80)` | Sí | — | 17 | — |
| `advance_rule` | `varchar(40)` | No | — | 17 | — |
| `approval_mode` | `varchar(40)` | Sí | — | 17 | — |
| `status` | `varchar(40)` | No | `'PENDING'::character varying` | 17 | — |
| `definition_json` | `jsonb` | No | — | 17 | — |
| `execution_json` | `jsonb` | No | `'{}'::jsonb` | 17 | — |
| `started_at` | `timestamptz` | Sí | — | 17 | — |
| `due_at` | `timestamptz` | Sí | — | 17 | — |
| `completed_at` | `timestamptz` | Sí | — | 17 | — |
| `completed_by_user_id` | `uuid` | Sí | — | 17 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |

**Claves y restricciones:**

- `contract_flow_stages_completed_by_user_id_fkey`: `FOREIGN KEY (completed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contract_flow_stages_instance_id_fkey`: `FOREIGN KEY (instance_id) REFERENCES contract_flow_instances(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_flow_stages_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `contract_flow_stages_instance_id_sequence_key`: único `USING btree (instance_id, sequence)`
- `contract_flow_stages_instance_id_status_idx`: `USING btree (instance_id, status)`

<a id="contract_flow_events"></a>

### contract_flow_events

Eventos registrados durante la ejecución de un flujo contractual.

**Modelo Prisma:** `ContractFlowEvent`. **Creada en:** [20261215200000_contract_flow_instances](../../../backend/prisma/migrations/20261215200000_contract_flow_instances/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 17 | — |
| `instance_id` | `uuid` | No | — | 17 | — |
| `stage_id` | `uuid` | Sí | — | 17 | — |
| `event_type` | `varchar(80)` | No | — | 17 | — |
| `description` | `text` | No | — | 17 | — |
| `metadata` | `jsonb` | No | `'{}'::jsonb` | 17 | — |
| `actor_user_id` | `uuid` | No | — | 17 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 17 | — |

**Claves y restricciones:**

- `contract_flow_events_actor_user_id_fkey`: `FOREIGN KEY (actor_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `contract_flow_events_instance_id_fkey`: `FOREIGN KEY (instance_id) REFERENCES contract_flow_instances(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `contract_flow_events_pkey`: `PRIMARY KEY (id)`
- `contract_flow_events_stage_id_fkey`: `FOREIGN KEY (stage_id) REFERENCES contract_flow_stages(id) ON UPDATE RESTRICT ON DELETE SET NULL`

**Índices adicionales:**

- `contract_flow_events_instance_id_created_at_idx`: `USING btree (instance_id, created_at)`
- `contract_flow_events_stage_id_created_at_idx`: `USING btree (stage_id, created_at)`

## 5. Proveedores e infraestructura de red

<a id="suppliers"></a>

### suppliers

Proveedores de cada empresa.

**Modelo Prisma:** `Supplier`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `code` | `varchar(40)` | No | — | 7 | — |
| `legal_name` | `varchar(200)` | No | — | 7 | — |
| `tax_id` | `varchar(11)` | Sí | — | 7 | — |
| `email` | `varchar(254)` | Sí | — | 7 | — |
| `phone` | `varchar(30)` | Sí | — | 7 | — |
| `address` | `text` | Sí | — | 7 | — |
| `contact_name` | `varchar(150)` | Sí | — | 7 | — |
| `notes` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `deleted_at` | `timestamptz` | Sí | — | 7 | — |
| `trade_name` | `varchar(200)` | Sí | — | 9 | — |
| `person_type` | `varchar(40)` | Sí | — | 20 | — |
| `country_code` | `varchar(2)` | Sí | `'PE'::character varying` | 20 | — |
| `status` | `varchar(40)` | No | `'ACTIVE'::character varying` | 20 | — |
| `billing_frequency` | `varchar(40)` | Sí | — | 20 | — |
| `due_day` | `integer` | Sí | — | 20 | — |
| `invoice_email` | `varchar(254)` | Sí | — | 20 | — |
| `payment_reference` | `varchar(120)` | Sí | — | 20 | — |
| `support_hours` | `text` | Sí | — | 20 | — |
| `support_procedure` | `text` | Sí | — | 20 | — |
| `created_by_user_id` | `uuid` | Sí | — | 20 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 20 | — |

**Claves y restricciones:**

- `suppliers_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `suppliers_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `suppliers_company_code_key`: único `USING btree (company_id, code)`
- `suppliers_company_id_status_idx`: `USING btree (company_id, status)`
- `suppliers_company_id_tax_id_idx`: `USING btree (company_id, tax_id)`
- `suppliers_company_name_idx`: `USING btree (company_id, legal_name)`

<a id="supplier_contacts"></a>

### supplier_contacts

Personas de contacto de un proveedor.

**Modelo Prisma:** `SupplierContact`. **Creada en:** [20261212190000_suppliers_devices_and_grants](../../../backend/prisma/migrations/20261212190000_suppliers_devices_and_grants/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 9 | — |
| `supplier_id` | `uuid` | No | — | 9 | — |
| `level` | `integer` | No | `1` | 9 | — |
| `name` | `varchar(150)` | No | — | 9 | — |
| `phone` | `varchar(30)` | Sí | — | 9 | — |
| `email` | `varchar(254)` | Sí | — | 9 | — |
| `channel` | `varchar(40)` | Sí | — | 9 | — |
| `schedule` | `varchar(120)` | Sí | — | 9 | — |
| `notes` | `text` | Sí | — | 9 | — |
| `role` | `varchar(80)` | Sí | — | 20 | — |
| `is_primary` | `boolean` | No | `false` | 20 | — |

**Claves y restricciones:**

- `supplier_contacts_pkey`: `PRIMARY KEY (id)`
- `supplier_contacts_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `supplier_contacts_supplier_idx`: `USING btree (supplier_id, level)`

<a id="supplier_bank_accounts"></a>

### supplier_bank_accounts

Cuenta bancaria cifrada. Las vistas ordinarias solo reciben los últimos dígitos.

**Modelo Prisma:** `SupplierBankAccount`. **Creada en:** [20261212190000_suppliers_devices_and_grants](../../../backend/prisma/migrations/20261212190000_suppliers_devices_and_grants/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 9 | — |
| `supplier_id` | `uuid` | No | — | 9 | — |
| `bank_name` | `varchar(120)` | No | — | 9 | — |
| `currency` | `varchar(3)` | No | — | 9 | — |
| `account_type` | `varchar(40)` | No | — | 9 | — |
| `account_cipher` | `text` | No | — | 9 | — |
| `account_last4` | `varchar(4)` | No | — | 9 | — |
| `cci_cipher` | `text` | Sí | — | 9 | — |
| `cci_last4` | `varchar(4)` | Sí | — | 9 | — |
| `holder_name` | `varchar(200)` | No | — | 9 | — |
| `payment_reference` | `varchar(120)` | Sí | — | 9 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 9 | — |
| `swift` | `varchar(40)` | Sí | — | 20 | — |
| `payment_instructions` | `text` | Sí | — | 20 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 20 | — |

**Claves y restricciones:**

- `supplier_bank_accounts_pkey`: `PRIMARY KEY (id)`
- `supplier_bank_accounts_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `supplier_bank_accounts_supplier_idx`: `USING btree (supplier_id)`

<a id="supplier_services"></a>

### supplier_services

Servicios contratados a proveedores.

**Modelo Prisma:** `SupplierService`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `supplier_id` | `uuid` | No | — | 7 | — |
| `name` | `varchar(160)` | No | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `currency` | `varchar(3)` | Sí | — | 7 | — |
| `amount` | `numeric(12,2)` | Sí | — | 7 | — |
| `started_on` | `date` | Sí | — | 7 | — |
| `ended_on` | `date` | Sí | — | 7 | — |
| `status` | `varchar(40)` | Sí | — | 7 | — |
| `notes` | `text` | Sí | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `service_type` | `varchar(80)` | Sí | — | 9 | — |
| `capacity` | `varchar(80)` | Sí | — | 9 | — |
| `contract_number` | `varchar(60)` | Sí | — | 9 | — |
| `contract_date` | `date` | Sí | — | 9 | — |
| `installation_amount` | `numeric(12,2)` | Sí | — | 9 | — |
| `installation_currency` | `varchar(3)` | Sí | — | 9 | — |
| `client_label` | `varchar(200)` | Sí | — | 9 | — |
| `service_address` | `text` | Sí | — | 9 | — |
| `assigned_cidr` | `varchar(80)` | Sí | — | 9 | — |
| `lan_address` | `varchar(80)` | Sí | — | 9 | — |
| `gateway` | `varchar(80)` | Sí | — | 9 | — |
| `dns_primary` | `varchar(80)` | Sí | — | 9 | — |
| `dns_secondary` | `varchar(80)` | Sí | — | 9 | — |
| `address_pool` | `varchar(120)` | Sí | — | 9 | — |
| `vlan` | `varchar(20)` | Sí | — | 9 | — |
| `service_identifier` | `varchar(80)` | Sí | — | 9 | — |
| `technical_notes` | `text` | Sí | — | 9 | — |
| `subnet_mask` | `varchar(80)` | Sí | — | 20 | — |
| `circuit_id` | `varchar(80)` | Sí | — | 20 | — |
| `additional_identifier` | `varchar(80)` | Sí | — | 20 | — |
| `billing_frequency` | `varchar(40)` | Sí | — | 20 | — |

**Claves y restricciones:**

- `supplier_services_amount_check`: `CHECK (((amount IS NULL) OR (amount >= (0)::numeric)))`
- `supplier_services_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `supplier_services_pkey`: `PRIMARY KEY (id)`
- `supplier_services_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `supplier_services_company_id_status_idx`: `USING btree (company_id, status)`
- `supplier_services_company_idx`: `USING btree (company_id, supplier_id)`

<a id="supplier_service_changes"></a>

### supplier_service_changes

Historial de cambios de servicios de proveedores.

**Modelo Prisma:** `SupplierServiceChange`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `supplier_service_id` | `uuid` | No | — | 7 | — |
| `field` | `varchar(60)` | No | — | 7 | — |
| `previous_value` | `text` | Sí | — | 7 | — |
| `next_value` | `text` | Sí | — | 7 | — |
| `changed_by_user_id` | `uuid` | No | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `supplier_service_changes_fkey`: `FOREIGN KEY (supplier_service_id) REFERENCES supplier_services(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `supplier_service_changes_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `supplier_service_changes_idx`: `USING btree (supplier_service_id, created_at)`

<a id="company_service_records"></a>

### company_service_records

Registro administrativo de servicios contratados (BD-SERVICIOS). Distinto del catálogo comercial y de SupplierService.

**Modelo Prisma:** `CompanyServiceRecord`. **Creada en:** [20261214210000_company_service_records](../../../backend/prisma/migrations/20261214210000_company_service_records/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 15 | — |
| `company_id` | `uuid` | No | — | 15 | — |
| `supplier_id` | `uuid` | Sí | — | 15 | — |
| `document_type` | `varchar(60)` | No | — | 15 | — |
| `document_number` | `varchar(80)` | Sí | — | 15 | — |
| `model_reference` | `varchar(200)` | Sí | — | 15 | — |
| `service_description` | `text` | No | — | 15 | — |
| `issue_date` | `date` | Sí | — | 15 | — |
| `due_date` | `date` | Sí | — | 15 | — |
| `period` | `varchar(80)` | Sí | — | 15 | — |
| `amount` | `numeric(12,2)` | No | — | 15 | — |
| `payment_date` | `date` | Sí | — | 15 | — |
| `payment_method` | `varchar(60)` | Sí | — | 15 | — |
| `observations` | `text` | Sí | — | 15 | — |
| `historical_id` | `varchar(40)` | Sí | — | 15 | — |
| `created_by_user_id` | `uuid` | No | — | 15 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 15 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 15 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 15 | — |
| `deleted_at` | `timestamptz` | Sí | — | 15 | — |
| `provider_type` | `varchar(20)` | No | `'REGISTERED'::character varying` | 30 | — |
| `external_document_type` | `varchar(8)` | Sí | — | 30 | — |
| `external_document_number` | `varchar(11)` | Sí | — | 30 | — |
| `external_provider_name` | `varchar(200)` | Sí | — | 30 | — |
| `external_provider_status` | `varchar(120)` | Sí | — | 30 | — |
| `external_lookup_source` | `varchar(40)` | Sí | — | 30 | — |
| `external_lookup_at` | `timestamptz` | Sí | — | 30 | — |

**Claves y restricciones:**

- `company_service_records_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `company_service_records_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `company_service_records_pkey`: `PRIMARY KEY (id)`
- `company_service_records_provider_integrity`: `CHECK (((((provider_type)::text = 'REGISTERED'::text) AND (supplier_id IS NOT NULL) AND (external_document_type IS NULL) AND (external_document_number IS NULL) AND (external_provider_name IS NULL)) OR (((provider_type)::text = 'EXTERNAL'::text) AND (supplier_id IS NULL) AND ((external_document_type)::text = ANY ((ARRAY['RUC'::character varying, 'DNI'::character varying])::text[])) AND (external_document_number IS NOT NULL) AND (external_provider_name IS NOT NULL))))`
- `company_service_records_supplier_id_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `company_service_records_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `company_service_records_company_id_deleted_at_created_at_idx`: `USING btree (company_id, deleted_at, created_at)`
- `company_service_records_company_id_provider_type_idx`: `USING btree (company_id, provider_type)`
- `company_service_records_payment_date_idx`: `USING btree (payment_date)`
- `company_service_records_supplier_id_idx`: `USING btree (supplier_id)`

<a id="node_rentals"></a>

### node_rentals

Alquileres de nodos asociados a proveedores.

**Modelo Prisma:** `NodeRental`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `supplier_id` | `uuid` | No | — | 7 | — |
| `node_name` | `varchar(160)` | No | — | 7 | — |
| `address` | `text` | Sí | — | 7 | — |
| `currency` | `varchar(3)` | Sí | — | 7 | — |
| `amount` | `numeric(12,2)` | Sí | — | 7 | — |
| `started_on` | `date` | Sí | — | 7 | — |
| `ended_on` | `date` | Sí | — | 7 | — |
| `notes` | `text` | Sí | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `node_rentals_amount_check`: `CHECK (((amount IS NULL) OR (amount >= (0)::numeric)))`
- `node_rentals_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `node_rentals_pkey`: `PRIMARY KEY (id)`
- `node_rentals_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `node_rentals_company_idx`: `USING btree (company_id, supplier_id)`

<a id="network_nodes"></a>

### network_nodes

Nodo de infraestructura de red (directorio, monitoreo y ficha de predio).

**Modelo Prisma:** `NetworkNode`. **Creada en:** [20261217120000_network_nodes](../../../backend/prisma/migrations/20261217120000_network_nodes/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 21 | — |
| `company_id` | `uuid` | No | — | 21 | — |
| `code` | `varchar(40)` | No | — | 21 | — |
| `name` | `varchar(160)` | No | — | 21 | — |
| `zone_label` | `varchar(160)` | Sí | — | 21 | — |
| `latitude` | `numeric(10,7)` | Sí | — | 21 | — |
| `longitude` | `numeric(10,7)` | Sí | — | 21 | — |
| `marker_color` | `varchar(7)` | No | — | 21 | — |
| `operational_status` | `varchar(40)` | No | `'ACTIVE'::character varying` | 21 | — |
| `landlord_name` | `varchar(200)` | Sí | — | 21 | — |
| `agreement_condition` | `text` | Sí | — | 21 | — |
| `covered_service` | `text` | Sí | — | 21 | — |
| `economic_condition` | `text` | Sí | — | 21 | — |
| `payment_summary` | `varchar(200)` | Sí | — | 21 | — |
| `address` | `text` | Sí | — | 21 | — |
| `notes` | `text` | Sí | — | 21 | — |
| `is_active` | `boolean` | No | `true` | 21 | — |
| `created_by_user_id` | `uuid` | No | — | 21 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 21 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 21 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 21 | — |
| `deleted_at` | `timestamptz` | Sí | — | 21 | — |
| `node_type` | `varchar(40)` | No | `'DISTRIBUTION'::character varying` | 22 | — |
| `description` | `text` | Sí | — | 22 | — |
| `department` | `varchar(80)` | Sí | — | 22 | — |
| `province` | `varchar(80)` | Sí | — | 22 | — |
| `district` | `varchar(80)` | Sí | — | 22 | — |
| `location_reference` | `varchar(160)` | Sí | — | 22 | — |
| `location_updated_at` | `timestamptz` | Sí | — | 22 | — |
| `landlord_kind` | `varchar(20)` | Sí | — | 22 | — |
| `customer_id` | `uuid` | Sí | — | 22 | — |
| `landlord_document_type` | `varchar(10)` | Sí | — | 22 | — |
| `landlord_document_number` | `varchar(20)` | Sí | — | 22 | — |
| `landlord_phone` | `varchar(30)` | Sí | — | 22 | — |
| `landlord_email` | `varchar(254)` | Sí | — | 22 | — |
| `property_condition` | `varchar(40)` | Sí | — | 22 | — |
| `payment_modality` | `varchar(40)` | Sí | — | 22 | — |
| `amount` | `numeric(12,2)` | Sí | — | 22 | — |
| `currency` | `varchar(3)` | Sí | — | 22 | — |
| `periodicity` | `varchar(40)` | Sí | — | 22 | — |
| `covered_concepts` | `jsonb` | No | `'[]'::jsonb` | 22 | — |
| `agreement_started_on` | `date` | Sí | — | 22 | — |
| `agreement_ended_on` | `date` | Sí | — | 22 | — |
| `agreement_notes` | `text` | Sí | — | 22 | — |
| `primary_photo_path` | `text` | Sí | — | 22 | — |
| `primary_photo_file_name` | `varchar(255)` | Sí | — | 22 | — |
| `primary_photo_mime_type` | `varchar(100)` | Sí | — | 22 | — |
| `primary_photo_size_bytes` | `bigint` | Sí | — | 22 | — |

**Claves y restricciones:**

- `network_nodes_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `network_nodes_coords_pair_chk`: `CHECK ((((latitude IS NULL) AND (longitude IS NULL)) OR ((latitude IS NOT NULL) AND (longitude IS NOT NULL))))`
- `network_nodes_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `network_nodes_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `network_nodes_latitude_range_chk`: `CHECK (((latitude IS NULL) OR ((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))))`
- `network_nodes_longitude_range_chk`: `CHECK (((longitude IS NULL) OR ((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))))`
- `network_nodes_marker_color_chk`: `CHECK (((marker_color)::text ~ '^#[0-9A-Fa-f]{6}$'::text))`
- `network_nodes_pkey`: `PRIMARY KEY (id)`
- `network_nodes_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `network_nodes_company_id_code_key`: único `USING btree (company_id, code)`
- `network_nodes_company_id_deleted_at_name_idx`: `USING btree (company_id, deleted_at, name)`
- `network_nodes_company_id_node_type_idx`: `USING btree (company_id, node_type)`
- `network_nodes_company_id_operational_status_idx`: `USING btree (company_id, operational_status)`
- `network_nodes_customer_id_idx`: `USING btree (customer_id)`

<a id="network_node_media"></a>

### network_node_media

Archivos multimedia de los nodos de red.

**Modelo Prisma:** `NetworkNodeMedia`. **Creada en:** [20261217180000_network_nodes_directory](../../../backend/prisma/migrations/20261217180000_network_nodes_directory/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 22 | — |
| `network_node_id` | `uuid` | No | — | 22 | — |
| `kind` | `varchar(20)` | No | — | 22 | — |
| `file_path` | `text` | No | — | 22 | — |
| `file_name` | `varchar(255)` | No | — | 22 | — |
| `mime_type` | `varchar(100)` | No | — | 22 | — |
| `size_bytes` | `bigint` | No | — | 22 | — |
| `sort_order` | `integer` | No | `0` | 22 | — |
| `uploaded_by_user_id` | `uuid` | No | — | 22 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 22 | — |

**Claves y restricciones:**

- `network_node_media_network_node_id_fkey`: `FOREIGN KEY (network_node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `network_node_media_pkey`: `PRIMARY KEY (id)`
- `network_node_media_uploaded_by_user_id_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `network_node_media_network_node_id_kind_sort_order_idx`: `USING btree (network_node_id, kind, sort_order)`

<a id="network_node_status_history"></a>

### network_node_status_history

Historial de estados de los nodos de red.

**Modelo Prisma:** `NetworkNodeStatusHistory`. **Creada en:** [20261217180000_network_nodes_directory](../../../backend/prisma/migrations/20261217180000_network_nodes_directory/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 22 | — |
| `network_node_id` | `uuid` | No | — | 22 | — |
| `previous_status` | `varchar(40)` | Sí | — | 22 | — |
| `next_status` | `varchar(40)` | No | — | 22 | — |
| `reason` | `text` | Sí | — | 22 | — |
| `changed_by_user_id` | `uuid` | No | — | 22 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 22 | — |

**Claves y restricciones:**

- `network_node_status_history_changed_by_user_id_fkey`: `FOREIGN KEY (changed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `network_node_status_history_network_node_id_fkey`: `FOREIGN KEY (network_node_id) REFERENCES network_nodes(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `network_node_status_history_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `network_node_status_history_network_node_id_created_at_idx`: `USING btree (network_node_id, created_at)`

## 6. Almacén e inventario

<a id="product_categories"></a>

### product_categories

Categorías de productos.

**Modelo Prisma:** `ProductCategory`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `code` | `varchar(50)` | No | — | 7 | — |
| `name` | `varchar(120)` | No | — | 7 | — |
| `parent_id` | `uuid` | Sí | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `product_categories_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `product_categories_parent_fkey`: `FOREIGN KEY (parent_id) REFERENCES product_categories(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `product_categories_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `product_categories_company_code_key`: único `USING btree (company_id, code)`
- `product_categories_parent_idx`: `USING btree (company_id, parent_id)`

<a id="brands"></a>

### brands

Marcas de productos.

**Modelo Prisma:** `Brand`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `name` | `varchar(120)` | No | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `brands_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `brands_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `brands_company_name_key`: único `USING btree (company_id, name)`

<a id="units_of_measure"></a>

### units_of_measure

Catálogo global de unidades. No pertenece a una empresa.

**Modelo Prisma:** `UnitOfMeasure`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `name` | `varchar(80)` | No | — | 7 | — |
| `symbol` | `varchar(20)` | No | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `units_of_measure_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `units_of_measure_name_key`: único `USING btree (name)`
- `units_of_measure_symbol_key`: único `USING btree (symbol)`

<a id="warehouses"></a>

### warehouses

Almacenes de cada empresa.

**Modelo Prisma:** `Warehouse`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `code` | `varchar(50)` | No | — | 7 | — |
| `name` | `varchar(120)` | No | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `address` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |

**Claves y restricciones:**

- `warehouses_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouses_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `warehouses_company_code_key`: único `USING btree (company_id, code)`

<a id="products"></a>

### products

Catálogo de productos de inventario.

**Modelo Prisma:** `Product`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `code` | `varchar(50)` | No | — | 7 | — |
| `name` | `varchar(200)` | No | — | 7 | — |
| `description` | `text` | Sí | — | 7 | — |
| `category_id` | `uuid` | No | — | 7 | — |
| `brand_id` | `uuid` | Sí | — | 7 | — |
| `model` | `varchar(120)` | Sí | — | 7 | — |
| `unit_id` | `uuid` | No | — | 7 | — |
| `barcode` | `varchar(100)` | Sí | — | 7 | — |
| `image_path` | `text` | Sí | — | 7 | — |
| `minimum_stock` | `numeric(12,2)` | No | `0` | 7 | — |
| `requires_serial` | `boolean` | No | `false` | 7 | — |
| `observations` | `text` | Sí | — | 7 | — |
| `is_active` | `boolean` | No | `true` | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `deleted_at` | `timestamptz` | Sí | — | 7 | — |

**Claves y restricciones:**

- `products_brand_fkey`: `FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `products_category_fkey`: `FOREIGN KEY (category_id) REFERENCES product_categories(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `products_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `products_minimum_stock_check`: `CHECK ((minimum_stock >= (0)::numeric))`
- `products_pkey`: `PRIMARY KEY (id)`
- `products_unit_fkey`: `FOREIGN KEY (unit_id) REFERENCES units_of_measure(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `products_brand_idx`: `USING btree (brand_id)`
- `products_category_idx`: `USING btree (category_id)`
- `products_company_barcode_key`: único `USING btree (company_id, barcode)`
- `products_company_code_key`: único `USING btree (company_id, code)`
- `products_company_name_idx`: `USING btree (company_id, name)`

<a id="inventory_movements"></a>

### inventory_movements

Movimientos del kardex de inventario.

**Modelo Prisma:** `InventoryMovement`. **Creada en:** [20261211230000_sprint2_customers_suppliers_warehouse](../../../backend/prisma/migrations/20261211230000_sprint2_customers_suppliers_warehouse/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 7 | — |
| `company_id` | `uuid` | No | — | 7 | — |
| `movement_code` | `varchar(50)` | No | — | 7 | — |
| `movement_type` | `varchar(30)` | No | — | 7 | — |
| `product_id` | `uuid` | No | — | 7 | — |
| `warehouse_origin_id` | `uuid` | Sí | — | 7 | — |
| `warehouse_destination_id` | `uuid` | Sí | — | 7 | — |
| `technician_id` | `uuid` | Sí | — | 7 | — |
| `quantity` | `numeric(12,2)` | No | — | 7 | — |
| `operational_status` | `varchar(30)` | No | — | 7 | — |
| `adjustment_sign` | `integer` | Sí | — | 7 | — |
| `reference` | `varchar(100)` | Sí | — | 7 | — |
| `reason` | `text` | Sí | — | 7 | — |
| `status` | `varchar(20)` | No | — | 7 | — |
| `registered_by` | `uuid` | No | — | 7 | — |
| `confirmed_at` | `timestamptz` | Sí | — | 7 | — |
| `observations` | `text` | Sí | — | 7 | — |
| `task_id` | `uuid` | Sí | — | 7 | — |
| `device_id` | `uuid` | Sí | — | 7 | — |
| `idempotency_key` | `uuid` | Sí | — | 7 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 7 | — |
| `document_id` | `uuid` | Sí | — | 38 | — |
| `document_item_id` | `uuid` | Sí | — | 38 | — |

**Claves y restricciones:**

- `inventory_movements_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_condition_check`: `CHECK (((operational_status)::text = ANY ((ARRAY['NEW'::character varying, 'USED'::character varying, 'DAMAGED'::character varying])::text[])))`
- `inventory_movements_confirmed_check`: `CHECK ((((status)::text <> 'CONFIRMED'::text) OR (confirmed_at IS NOT NULL)))`
- `inventory_movements_destination_fkey`: `FOREIGN KEY (warehouse_destination_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_document_item_id_fkey`: `FOREIGN KEY (document_item_id) REFERENCES warehouse_movement_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_origin_fkey`: `FOREIGN KEY (warehouse_origin_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_pkey`: `PRIMARY KEY (id)`
- `inventory_movements_product_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_quantity_check`: `CHECK ((quantity > (0)::numeric))`
- `inventory_movements_sign_check`: `CHECK (((adjustment_sign IS NULL) OR (adjustment_sign = ANY (ARRAY['-1'::integer, 1]))))`
- `inventory_movements_status_check`: `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'CONFIRMED'::character varying, 'VOIDED'::character varying])::text[])))`
- `inventory_movements_technician_fkey`: `FOREIGN KEY (technician_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `inventory_movements_type_check`: `CHECK (((movement_type)::text = ANY ((ARRAY['ENTRY'::character varying, 'EXIT'::character varying, 'RETURN'::character varying, 'TRANSFER'::character varying, 'ADJUSTMENT'::character varying, 'WRITE_OFF'::character varying])::text[])))`
- `inventory_movements_user_fkey`: `FOREIGN KEY (registered_by) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `inventory_movements_company_code_key`: único `USING btree (company_id, movement_code)`
- `inventory_movements_company_idempotency_key`: único `USING btree (company_id, idempotency_key)`
- `inventory_movements_destination_idx`: `USING btree (warehouse_destination_id, created_at)`
- `inventory_movements_document_id_idx`: `USING btree (document_id)`
- `inventory_movements_origin_idx`: `USING btree (warehouse_origin_id, created_at)`
- `inventory_movements_product_idx`: `USING btree (product_id, created_at)`
- `inventory_movements_status_idx`: `USING btree (status, movement_type)`
- `inventory_movements_task_idx`: `USING btree (task_id)`

<a id="warehouse_movements"></a>

### warehouse_movements

Documento de movimiento de almacén: cabecera de entradas y salidas.

**Modelo Prisma:** `WarehouseMovement`. **Creada en:** [20261223120000_warehouse_movements](../../../backend/prisma/migrations/20261223120000_warehouse_movements/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 38 | — |
| `company_id` | `uuid` | No | — | 38 | — |
| `code` | `varchar(40)` | No | — | 38 | — |
| `movement_type` | `varchar(10)` | No | — | 38 | — |
| `movement_at` | `timestamptz` | No | — | 38 | — |
| `warehouse_id` | `uuid` | No | — | 38 | — |
| `origin` | `varchar(20)` | No | — | 38 | — |
| `reason` | `varchar(40)` | Sí | — | 38 | — |
| `destination` | `varchar(80)` | Sí | — | 38 | — |
| `destination_detail` | `varchar(200)` | Sí | — | 38 | — |
| `reference` | `varchar(120)` | Sí | — | 38 | — |
| `notes` | `text` | Sí | — | 38 | — |
| `requires_return` | `boolean` | No | `false` | 38 | — |
| `expected_return_at` | `date` | Sí | — | 38 | — |
| `return_status` | `varchar(20)` | No | `'NONE'::character varying` | 38 | — |
| `source_movement_id` | `uuid` | Sí | — | 38 | — |
| `status` | `varchar(20)` | No | — | 38 | — |
| `registered_by_user_id` | `uuid` | No | — | 38 | — |
| `confirmed_by_user_id` | `uuid` | Sí | — | 38 | — |
| `confirmed_at` | `timestamptz` | Sí | — | 38 | — |
| `voided_by_user_id` | `uuid` | Sí | — | 38 | — |
| `voided_at` | `timestamptz` | Sí | — | 38 | — |
| `idempotency_key` | `varchar(80)` | Sí | — | 38 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 38 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 38 | — |

**Claves y restricciones:**

- `warehouse_movements_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movements_confirmed_by_user_id_fkey`: `FOREIGN KEY (confirmed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movements_pkey`: `PRIMARY KEY (id)`
- `warehouse_movements_registered_by_user_id_fkey`: `FOREIGN KEY (registered_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movements_source_movement_id_fkey`: `FOREIGN KEY (source_movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movements_voided_by_user_id_fkey`: `FOREIGN KEY (voided_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movements_warehouse_id_fkey`: `FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `warehouse_movements_company_id_code_key`: único `USING btree (company_id, code)`
- `warehouse_movements_company_id_idempotency_key_key`: único `USING btree (company_id, idempotency_key)`
- `warehouse_movements_company_id_movement_at_idx`: `USING btree (company_id, movement_at)`
- `warehouse_movements_company_id_movement_type_status_idx`: `USING btree (company_id, movement_type, status)`
- `warehouse_movements_source_movement_id_idx`: `USING btree (source_movement_id)`
- `warehouse_movements_warehouse_id_movement_at_idx`: `USING btree (warehouse_id, movement_at)`

<a id="warehouse_movement_items"></a>

### warehouse_movement_items

Detalle de productos de un documento de movimiento de almacén.

**Modelo Prisma:** `WarehouseMovementItem`. **Creada en:** [20261223120000_warehouse_movements](../../../backend/prisma/migrations/20261223120000_warehouse_movements/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 38 | — |
| `movement_id` | `uuid` | No | — | 38 | — |
| `product_id` | `uuid` | No | — | 38 | — |
| `warehouse_id` | `uuid` | No | — | 38 | — |
| `sku_snapshot` | `varchar(50)` | No | — | 38 | — |
| `product_name_snapshot` | `varchar(200)` | No | — | 38 | — |
| `brand_snapshot` | `varchar(120)` | Sí | — | 38 | — |
| `model_snapshot` | `varchar(120)` | Sí | — | 38 | — |
| `serial_number` | `varchar(80)` | Sí | — | 38 | — |
| `qr_code` | `varchar(80)` | Sí | — | 38 | — |
| `quantity` | `numeric(12,2)` | No | — | 38 | — |
| `unit_symbol` | `varchar(20)` | No | — | 38 | — |
| `condition` | `varchar(20)` | Sí | — | 38 | — |
| `source_item_id` | `uuid` | Sí | — | 38 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 38 | — |

**Claves y restricciones:**

- `warehouse_movement_items_movement_id_fkey`: `FOREIGN KEY (movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movement_items_pkey`: `PRIMARY KEY (id)`
- `warehouse_movement_items_product_id_fkey`: `FOREIGN KEY (product_id) REFERENCES products(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movement_items_source_item_id_fkey`: `FOREIGN KEY (source_item_id) REFERENCES warehouse_movement_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `warehouse_movement_items_movement_id_idx`: `USING btree (movement_id)`
- `warehouse_movement_items_product_id_idx`: `USING btree (product_id)`
- `warehouse_movement_items_source_item_id_idx`: `USING btree (source_item_id)`

<a id="warehouse_movement_responsibles"></a>

### warehouse_movement_responsibles

Empleados responsables de un movimiento de almacén.

**Modelo Prisma:** `WarehouseMovementResponsible`. **Creada en:** [20261223120000_warehouse_movements](../../../backend/prisma/migrations/20261223120000_warehouse_movements/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 38 | — |
| `movement_id` | `uuid` | No | — | 38 | — |
| `employee_id` | `uuid` | No | — | 38 | — |

**Claves y restricciones:**

- `warehouse_movement_responsibles_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movement_responsibles_movement_id_fkey`: `FOREIGN KEY (movement_id) REFERENCES warehouse_movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `warehouse_movement_responsibles_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `warehouse_movement_responsibles_employee_id_idx`: `USING btree (employee_id)`
- `warehouse_movement_responsibles_movement_id_employee_id_key`: único `USING btree (movement_id, employee_id)`

## 7. Tareas, órdenes de trabajo y aplicación móvil

<a id="work_orders"></a>

### work_orders

Órdenes de trabajo.

**Modelo Prisma:** `WorkOrder`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `customer_id` | `uuid` | No | — | 12 | — |
| `service_id` | `uuid` | Sí | — | 12 | — |
| `contract_id` | `uuid` | Sí | — | 12 | — |
| `code` | `varchar(40)` | No | — | 12 | — |
| `work_type` | `varchar(40)` | No | — | 12 | — |
| `address` | `text` | Sí | — | 12 | — |
| `latitude` | `numeric(9,6)` | Sí | — | 12 | — |
| `longitude` | `numeric(9,6)` | Sí | — | 12 | — |
| `description` | `text` | Sí | — | 12 | — |
| `expected_result` | `text` | Sí | — | 12 | — |
| `priority` | `varchar(40)` | Sí | — | 12 | — |
| `scheduled_on` | `date` | Sí | — | 12 | — |
| `due_on` | `date` | Sí | — | 12 | — |
| `status` | `varchar(40)` | No | `'PLANNED'::character varying` | 12 | — |
| `supervisor_employee_id` | `uuid` | Sí | — | 12 | — |
| `observations` | `text` | Sí | — | 12 | — |
| `created_by_user_id` | `uuid` | No | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |

**Claves y restricciones:**

- `work_orders_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_orders_contract_id_fkey`: `FOREIGN KEY (contract_id) REFERENCES service_contracts(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_orders_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_orders_pkey`: `PRIMARY KEY (id)`
- `work_orders_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_orders_supervisor_employee_id_fkey`: `FOREIGN KEY (supervisor_employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `work_orders_company_id_code_key`: único `USING btree (company_id, code)`
- `work_orders_company_id_status_work_type_idx`: `USING btree (company_id, status, work_type)`
- `work_orders_customer_id_idx`: `USING btree (customer_id)`

<a id="work_tasks"></a>

### work_tasks

Tareas operativas, independientes o asociadas a una orden.

**Modelo Prisma:** `WorkTask`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `company_id` | `uuid` | No | — | 12 | — |
| `work_order_id` | `uuid` | Sí | — | 12 | — |
| `title` | `varchar(200)` | No | — | 12 | — |
| `description` | `text` | Sí | — | 12 | — |
| `expected_result` | `text` | Sí | — | 12 | — |
| `status` | `varchar(40)` | No | `'PENDING'::character varying` | 12 | — |
| `scheduled_at` | `timestamptz` | Sí | — | 12 | — |
| `due_at` | `timestamptz` | Sí | — | 12 | — |
| `assigned_by_user_id` | `uuid` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `updated_at` | `timestamptz` | No | — | 12 | — |
| `code` | `varchar(40)` | No | — | 18 | — |
| `customer_id` | `uuid` | Sí | — | 18 | — |
| `predecessor_task_id` | `uuid` | Sí | — | 18 | — |
| `task_type` | `varchar(40)` | No | `'OTHER'::character varying` | 18 | — |
| `internal_notes` | `text` | Sí | — | 18 | — |
| `priority` | `varchar(40)` | No | `'NORMAL'::character varying` | 18 | — |
| `progress` | `integer` | No | `0` | 18 | — |
| `created_by_user_id` | `uuid` | Sí | — | 18 | — |
| `deleted_at` | `timestamptz` | Sí | — | 18 | — |
| `approval_status` | `varchar(40)` | No | `'NONE'::character varying` | 19 | — |
| `approved_by_user_id` | `uuid` | Sí | — | 19 | — |
| `approved_at` | `timestamptz` | Sí | — | 19 | — |
| `approval_comment` | `text` | Sí | — | 19 | — |

**Claves y restricciones:**

- `work_tasks_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_tasks_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_tasks_pkey`: `PRIMARY KEY (id)`
- `work_tasks_predecessor_task_id_fkey`: `FOREIGN KEY (predecessor_task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `work_tasks_work_order_id_fkey`: `FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON UPDATE RESTRICT ON DELETE SET NULL`

**Índices adicionales:**

- `work_tasks_approval_status_idx`: `USING btree (approval_status)`
- `work_tasks_company_id_code_key`: único `USING btree (company_id, code)`
- `work_tasks_company_id_status_deleted_at_idx`: `USING btree (company_id, status, deleted_at)`
- `work_tasks_company_id_status_idx`: `USING btree (company_id, status)`
- `work_tasks_customer_id_idx`: `USING btree (customer_id)`
- `work_tasks_predecessor_task_id_idx`: `USING btree (predecessor_task_id)`
- `work_tasks_work_order_id_idx`: `USING btree (work_order_id)`

<a id="task_assignments"></a>

### task_assignments

Asignaciones de tareas.

**Modelo Prisma:** `TaskAssignment`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `task_id` | `uuid` | No | — | 12 | — |
| `employee_id` | `uuid` | No | — | 12 | — |
| `is_primary` | `boolean` | No | `false` | 12 | — |
| `assigned_by_user_id` | `uuid` | No | — | 12 | — |
| `assigned_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `unassigned_at` | `timestamptz` | Sí | — | 12 | — |
| `reason` | `text` | Sí | — | 12 | — |

**Claves y restricciones:**

- `task_assignments_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `task_assignments_pkey`: `PRIMARY KEY (id)`
- `task_assignments_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_assignments_employee_id_idx`: `USING btree (employee_id)`
- `task_assignments_task_id_idx`: `USING btree (task_id)`

<a id="task_status_history"></a>

### task_status_history

Historial de estados de las tareas.

**Modelo Prisma:** `TaskStatusHistory`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `task_id` | `uuid` | No | — | 12 | — |
| `from_status` | `varchar(40)` | Sí | — | 12 | — |
| `to_status` | `varchar(40)` | No | — | 12 | — |
| `changed_by_user_id` | `uuid` | No | — | 12 | — |
| `source` | `varchar(20)` | No | `'web'::character varying` | 12 | — |
| `observation` | `text` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |

**Claves y restricciones:**

- `task_status_history_pkey`: `PRIMARY KEY (id)`
- `task_status_history_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_status_history_task_id_created_at_idx`: `USING btree (task_id, created_at)`

<a id="task_evidences"></a>

### task_evidences

Evidencias adjuntas a las tareas.

**Modelo Prisma:** `TaskEvidence`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `task_id` | `uuid` | No | — | 12 | — |
| `category` | `varchar(40)` | No | — | 12 | — |
| `file_path` | `text` | No | — | 12 | — |
| `file_name` | `varchar(255)` | No | — | 12 | — |
| `mime_type` | `varchar(100)` | No | — | 12 | — |
| `size_bytes` | `bigint` | No | — | 12 | — |
| `captured_by_user_id` | `uuid` | No | — | 12 | — |
| `captured_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |

**Claves y restricciones:**

- `task_evidences_pkey`: `PRIMARY KEY (id)`
- `task_evidences_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_evidences_task_id_category_idx`: `USING btree (task_id, category)`

<a id="task_checklist_items"></a>

### task_checklist_items

Elementos de la lista de verificación de una tarea.

**Modelo Prisma:** `TaskChecklistItem`. **Creada en:** [20261216120000_work_tasks_summary_and_registration](../../../backend/prisma/migrations/20261216120000_work_tasks_summary_and_registration/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 18 | — |
| `task_id` | `uuid` | No | — | 18 | — |
| `title` | `varchar(240)` | No | — | 18 | — |
| `position` | `integer` | No | `0` | 18 | — |
| `is_required` | `boolean` | No | `true` | 18 | — |
| `completed` | `boolean` | No | `false` | 18 | — |
| `completed_at` | `timestamptz` | Sí | — | 18 | — |
| `completed_by_user_id` | `uuid` | Sí | — | 18 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 18 | — |

**Claves y restricciones:**

- `task_checklist_items_pkey`: `PRIMARY KEY (id)`
- `task_checklist_items_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_checklist_items_task_id_position_idx`: `USING btree (task_id, "position")`

<a id="task_evidence_requirements"></a>

### task_evidence_requirements

Evidencias requeridas para una tarea.

**Modelo Prisma:** `TaskEvidenceRequirement`. **Creada en:** [20261216120000_work_tasks_summary_and_registration](../../../backend/prisma/migrations/20261216120000_work_tasks_summary_and_registration/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 18 | — |
| `task_id` | `uuid` | No | — | 18 | — |
| `stage` | `varchar(40)` | No | — | 18 | — |
| `required_count` | `integer` | No | `0` | 18 | — |
| `is_required` | `boolean` | No | `false` | 18 | — |
| `position` | `integer` | No | `0` | 18 | — |

**Claves y restricciones:**

- `task_evidence_requirements_pkey`: `PRIMARY KEY (id)`
- `task_evidence_requirements_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_evidence_requirements_task_id_idx`: `USING btree (task_id)`
- `task_evidence_requirements_task_id_stage_key`: único `USING btree (task_id, stage)`

<a id="task_comments"></a>

### task_comments

Comentarios de seguimiento de una tarea.

**Modelo Prisma:** `TaskComment`. **Creada en:** [20261216180000_technical_follow_up](../../../backend/prisma/migrations/20261216180000_technical_follow_up/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 19 | — |
| `task_id` | `uuid` | No | — | 19 | — |
| `employee_id` | `uuid` | Sí | — | 19 | — |
| `stage` | `varchar(40)` | Sí | — | 19 | — |
| `body` | `text` | No | — | 19 | — |
| `created_by_user_id` | `uuid` | No | — | 19 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 19 | — |

**Claves y restricciones:**

- `task_comments_pkey`: `PRIMARY KEY (id)`
- `task_comments_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `task_comments_task_id_created_at_idx`: `USING btree (task_id, created_at)`

<a id="technician_location_reports"></a>

### technician_location_reports

Ubicaciones reportadas por los técnicos para el seguimiento técnico.

**Modelo Prisma:** `TechnicianLocationReport`. **Creada en:** [20261216180000_technical_follow_up](../../../backend/prisma/migrations/20261216180000_technical_follow_up/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 19 | — |
| `company_id` | `uuid` | No | — | 19 | — |
| `employee_id` | `uuid` | No | — | 19 | — |
| `task_id` | `uuid` | Sí | — | 19 | — |
| `latitude` | `numeric(9,6)` | No | — | 19 | — |
| `longitude` | `numeric(9,6)` | No | — | 19 | — |
| `accuracy_meters` | `numeric(8,2)` | Sí | — | 19 | — |
| `device_id` | `varchar(120)` | Sí | — | 19 | — |
| `recorded_at` | `timestamptz` | No | — | 19 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 19 | — |

**Claves y restricciones:**

- `technician_location_reports_employee_id_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `technician_location_reports_pkey`: `PRIMARY KEY (id)`
- `technician_location_reports_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE SET NULL`

**Índices adicionales:**

- `technician_location_reports_company_id_recorded_at_idx`: `USING btree (company_id, recorded_at)`
- `technician_location_reports_employee_id_recorded_at_idx`: `USING btree (employee_id, recorded_at)`
- `technician_location_reports_task_id_idx`: `USING btree (task_id)`

<a id="conformity_acts"></a>

### conformity_acts

Actas de conformidad.

**Modelo Prisma:** `ConformityAct`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `task_id` | `uuid` | No | — | 12 | — |
| `work_type` | `varchar(40)` | No | — | 12 | — |
| `observations` | `text` | Sí | — | 12 | — |
| `technician_employee_id` | `uuid` | Sí | — | 12 | — |
| `signed_at` | `timestamptz` | Sí | — | 12 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |

**Claves y restricciones:**

- `conformity_acts_pkey`: `PRIMARY KEY (id)`
- `conformity_acts_task_id_fkey`: `FOREIGN KEY (task_id) REFERENCES work_tasks(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `conformity_acts_task_id_idx`: `USING btree (task_id)`

<a id="act_signatures"></a>

### act_signatures

Firmas de las actas de conformidad.

**Modelo Prisma:** `ActSignature`. **Creada en:** [20261214120000_sprint2_close_and_ops_modules](../../../backend/prisma/migrations/20261214120000_sprint2_close_and_ops_modules/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 12 | — |
| `act_id` | `uuid` | No | — | 12 | — |
| `signature_path` | `text` | No | — | 12 | — |
| `signed_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 12 | — |
| `signer_label` | `varchar(150)` | Sí | — | 12 | — |

**Claves y restricciones:**

- `act_signatures_act_id_fkey`: `FOREIGN KEY (act_id) REFERENCES conformity_acts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `act_signatures_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `act_signatures_act_id_idx`: `USING btree (act_id)`

<a id="enrolled_devices"></a>

### enrolled_devices

Dispositivo enrolado por la app. La MAC no se usa como identidad.

**Modelo Prisma:** `EnrolledDevice`. **Creada en:** [20261212190000_suppliers_devices_and_grants](../../../backend/prisma/migrations/20261212190000_suppliers_devices_and_grants/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 9 | — |
| `user_id` | `uuid` | No | — | 9 | — |
| `install_id` | `varchar(80)` | No | — | 9 | — |
| `platform` | `varchar(20)` | No | — | 9 | — |
| `model` | `varchar(80)` | Sí | — | 9 | — |
| `app_version` | `varchar(40)` | Sí | — | 9 | — |
| `status` | `varchar(20)` | No | `'ACTIVE'::character varying` | 9 | — |
| `enrolled_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 9 | — |
| `revoked_at` | `timestamptz` | Sí | — | 9 | — |
| `revoked_by_user_id` | `uuid` | Sí | — | 9 | — |

**Claves y restricciones:**

- `enrolled_devices_pkey`: `PRIMARY KEY (id)`
- `enrolled_devices_revoked_by_fkey`: `FOREIGN KEY (revoked_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `enrolled_devices_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `enrolled_devices_user_idx`: `USING btree (user_id, status)`

<a id="mobile_app_accesses"></a>

### mobile_app_accesses

Autorización administrativa para H-ISP App. Distinta del enrolamiento del dispositivo.

**Modelo Prisma:** `MobileAppAccess`. **Creada en:** [20261218150000_mobile_app_access](../../../backend/prisma/migrations/20261218150000_mobile_app_access/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 27 | — |
| `employee_id` | `uuid` | No | — | 27 | — |
| `user_id` | `uuid` | No | — | 27 | — |
| `company_id` | `uuid` | No | — | 27 | — |
| `status` | `varchar(20)` | No | `'PENDING'::character varying` | 27 | — |
| `reference_mac` | `varchar(40)` | Sí | — | 27 | — |
| `created_by_user_id` | `uuid` | Sí | — | 27 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 27 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 27 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 27 | — |

**Claves y restricciones:**

- `mobile_app_accesses_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `mobile_app_accesses_created_by_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `mobile_app_accesses_employee_fkey`: `FOREIGN KEY (employee_id) REFERENCES employees(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `mobile_app_accesses_pkey`: `PRIMARY KEY (id)`
- `mobile_app_accesses_updated_by_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `mobile_app_accesses_user_fkey`: `FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE`

**Índices adicionales:**

- `mobile_app_accesses_company_status_idx`: `USING btree (company_id, status)`
- `mobile_app_accesses_employee_id_key`: único `USING btree (employee_id)`
- `mobile_app_accesses_user_id_key`: único `USING btree (user_id)`

## 8. Facturación y cobranza

<a id="document_series"></a>

### document_series

Serie y correlativo por empresa y tipo documental. Reserva en transacción.

**Modelo Prisma:** `DocumentSeries`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `document_type` | `varchar(40)` | No | — | 13 | — |
| `series` | `varchar(20)` | No | — | 13 | — |
| `next_number` | `integer` | No | `1` | 13 | — |
| `padding` | `integer` | No | `6` | 13 | — |
| `is_active` | `boolean` | No | `true` | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `updated_at` | `timestamptz` | No | — | 13 | — |

**Claves y restricciones:**

- `document_series_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `document_series_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `document_series_company_id_document_type_is_active_idx`: `USING btree (company_id, document_type, is_active)`
- `document_series_company_id_document_type_series_key`: único `USING btree (company_id, document_type, series)`

<a id="billing_concepts"></a>

### billing_concepts

Concepto facturable. Los precios históricos no alteran documentos emitidos.

**Modelo Prisma:** `BillingConcept`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `code` | `varchar(40)` | No | — | 13 | — |
| `name` | `varchar(160)` | No | — | 13 | — |
| `description` | `text` | Sí | — | 13 | — |
| `concept_kind` | `varchar(40)` | No | `'OTHER'::character varying` | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `unit_price` | `numeric(12,2)` | No | — | 13 | — |
| `is_active` | `boolean` | No | `true` | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `updated_at` | `timestamptz` | No | — | 13 | — |

**Claves y restricciones:**

- `billing_concepts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `billing_concepts_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `billing_concepts_company_id_code_key`: único `USING btree (company_id, code)`
- `billing_concepts_company_id_is_active_idx`: `USING btree (company_id, is_active)`

<a id="billing_concept_prices"></a>

### billing_concept_prices

Precios de los conceptos de facturación.

**Modelo Prisma:** `BillingConceptPrice`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `concept_id` | `uuid` | No | — | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `unit_price` | `numeric(12,2)` | No | — | 13 | — |
| `valid_from` | `date` | No | — | 13 | — |
| `valid_until` | `date` | Sí | — | 13 | — |
| `changed_by_user_id` | `uuid` | No | — | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |

**Claves y restricciones:**

- `billing_concept_prices_concept_id_fkey`: `FOREIGN KEY (concept_id) REFERENCES billing_concepts(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `billing_concept_prices_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `billing_concept_prices_concept_id_valid_from_idx`: `USING btree (concept_id, valid_from)`

<a id="billing_documents"></a>

### billing_documents

Documento emitido o en borrador. Emisión electrónica productiva deshabilitada hasta validación.

**Modelo Prisma:** `BillingDocument`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `customer_id` | `uuid` | No | — | 13 | — |
| `service_id` | `uuid` | Sí | — | 13 | — |
| `document_type` | `varchar(40)` | No | — | 13 | — |
| `series` | `varchar(20)` | No | — | 13 | — |
| `number` | `integer` | No | — | 13 | — |
| `full_number` | `varchar(40)` | No | — | 13 | — |
| `status` | `varchar(40)` | No | `'DRAFT'::character varying` | 13 | — |
| `delivery_status` | `varchar(40)` | No | `'PENDING'::character varying` | 13 | — |
| `delivery_note` | `text` | Sí | — | 13 | — |
| `delivered_on` | `date` | Sí | — | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `subtotal` | `numeric(14,2)` | No | — | 13 | — |
| `tax_amount` | `numeric(14,2)` | No | `0` | 13 | — |
| `total` | `numeric(14,2)` | No | — | 13 | — |
| `exchange_rate` | `numeric(12,6)` | Sí | — | 13 | — |
| `period_label` | `varchar(40)` | Sí | — | 13 | — |
| `issued_on` | `date` | Sí | — | 13 | — |
| `due_on` | `date` | Sí | — | 13 | — |
| `previous_debt` | `numeric(14,2)` | Sí | — | 13 | — |
| `observations` | `text` | Sí | — | 13 | — |
| `is_tax_document` | `boolean` | No | `false` | 13 | — |
| `tax_disclaimer` | `text` | Sí | — | 13 | — |
| `electronic_enabled` | `boolean` | No | `false` | 13 | — |
| `electronic_provider` | `varchar(80)` | Sí | — | 13 | — |
| `electronic_external_id` | `varchar(120)` | Sí | — | 13 | — |
| `electronic_status` | `varchar(40)` | Sí | — | 13 | — |
| `electronic_payload` | `jsonb` | Sí | — | 13 | — |
| `idempotency_key` | `uuid` | Sí | — | 13 | — |
| `created_by_user_id` | `uuid` | No | — | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `updated_at` | `timestamptz` | No | — | 13 | — |
| `tax_exempt` | `numeric(14,2)` | No | `0` | 28 | — |
| `tax_unaffected` | `numeric(14,2)` | No | `0` | 28 | — |
| `operation_type` | `varchar(40)` | Sí | — | 28 | — |
| `payment_form` | `varchar(20)` | Sí | — | 28 | — |
| `payment_method` | `varchar(40)` | Sí | — | 28 | — |
| `payment_term` | `varchar(80)` | Sí | — | 28 | — |
| `payment_reference` | `varchar(120)` | Sí | — | 28 | — |
| `party_document_type` | `varchar(20)` | Sí | — | 28 | — |
| `party_document_number` | `varchar(30)` | Sí | — | 28 | — |
| `party_name` | `varchar(200)` | Sí | — | 28 | — |
| `party_email` | `varchar(254)` | Sí | — | 28 | — |
| `party_phone` | `varchar(30)` | Sí | — | 28 | — |
| `party_address` | `text` | Sí | — | 28 | — |
| `exchange_rate_date` | `date` | Sí | — | 39 | — |
| `subtotal_pen` | `numeric(14,2)` | Sí | — | 39 | — |
| `tax_amount_pen` | `numeric(14,2)` | Sí | — | 39 | — |
| `total_pen` | `numeric(14,2)` | Sí | — | 39 | — |
| `status_reason` | `text` | Sí | — | 39 | — |
| `status_changed_by_user_id` | `uuid` | Sí | — | 39 | — |
| `status_changed_at` | `timestamptz` | Sí | — | 39 | — |

**Claves y restricciones:**

- `billing_documents_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `billing_documents_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `billing_documents_pkey`: `PRIMARY KEY (id)`
- `billing_documents_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `billing_documents_status_changed_by_fkey`: `FOREIGN KEY (status_changed_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `billing_documents_company_id_document_type_series_number_key`: único `USING btree (company_id, document_type, series, number)`
- `billing_documents_company_id_idempotency_key_key`: único `USING btree (company_id, idempotency_key)`
- `billing_documents_company_id_status_document_type_idx`: `USING btree (company_id, status, document_type)`
- `billing_documents_customer_id_issued_on_idx`: `USING btree (customer_id, issued_on)`

<a id="billing_document_lines"></a>

### billing_document_lines

Detalle de los documentos de facturación.

**Modelo Prisma:** `BillingDocumentLine`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `document_id` | `uuid` | No | — | 13 | — |
| `concept_id` | `uuid` | Sí | — | 13 | — |
| `code` | `varchar(40)` | No | — | 13 | — |
| `description` | `varchar(240)` | No | — | 13 | — |
| `quantity` | `numeric(12,2)` | No | — | 13 | — |
| `unit_price` | `numeric(12,2)` | No | — | 13 | — |
| `amount` | `numeric(14,2)` | No | — | 13 | — |
| `sort_order` | `integer` | No | `0` | 13 | — |
| `unit_code` | `varchar(40)` | Sí | — | 28 | — |
| `tax_affectation` | `varchar(20)` | Sí | — | 28 | — |
| `tax_amount` | `numeric(14,2)` | No | `0` | 28 | — |

**Claves y restricciones:**

- `billing_document_lines_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `billing_document_lines_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `billing_document_lines_document_id_sort_order_idx`: `USING btree (document_id, sort_order)`

<a id="billing_document_attachments"></a>

### billing_document_attachments

Archivos adjuntos de los comprobantes de facturación.

**Modelo Prisma:** `BillingDocumentAttachment`. **Creada en:** [20261224100000_billing_internal_vouchers](../../../backend/prisma/migrations/20261224100000_billing_internal_vouchers/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 39 | — |
| `document_id` | `uuid` | No | — | 39 | — |
| `company_id` | `uuid` | No | — | 39 | — |
| `original_name` | `varchar(255)` | No | — | 39 | — |
| `storage_key` | `varchar(400)` | No | — | 39 | — |
| `extension` | `varchar(10)` | No | — | 39 | — |
| `mime_type` | `varchar(120)` | No | — | 39 | — |
| `size_bytes` | `integer` | No | — | 39 | — |
| `version` | `integer` | No | `1` | 39 | — |
| `is_current` | `boolean` | No | `true` | 39 | — |
| `uploaded_by_user_id` | `uuid` | No | — | 39 | — |
| `uploaded_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 39 | — |
| `replaced_at` | `timestamptz` | Sí | — | 39 | — |

**Claves y restricciones:**

- `billing_document_attachments_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `billing_document_attachments_document_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `billing_document_attachments_pkey`: `PRIMARY KEY (id)`
- `billing_document_attachments_uploaded_by_fkey`: `FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `billing_document_attachments_document_idx`: `USING btree (document_id, is_current)`

<a id="received_billing_documents"></a>

### received_billing_documents

Comprobante recibido de proveedor. Independiente de la emisión de COTAS.

**Modelo Prisma:** `ReceivedBillingDocument`. **Creada en:** [20261218160000_billing_boletas](../../../backend/prisma/migrations/20261218160000_billing_boletas/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 28 | — |
| `company_id` | `uuid` | No | — | 28 | — |
| `supplier_id` | `uuid` | No | — | 28 | — |
| `document_type` | `varchar(40)` | No | `'SALES_RECEIPT'::character varying` | 28 | — |
| `series` | `varchar(20)` | No | — | 28 | — |
| `number` | `varchar(20)` | No | — | 28 | — |
| `full_number` | `varchar(40)` | No | — | 28 | — |
| `status` | `varchar(40)` | No | `'DRAFT'::character varying` | 28 | — |
| `currency` | `varchar(3)` | No | — | 28 | — |
| `subtotal` | `numeric(14,2)` | No | — | 28 | — |
| `tax_amount` | `numeric(14,2)` | No | `0` | 28 | — |
| `tax_exempt` | `numeric(14,2)` | No | `0` | 28 | — |
| `tax_unaffected` | `numeric(14,2)` | No | `0` | 28 | — |
| `total` | `numeric(14,2)` | No | — | 28 | — |
| `received_on` | `date` | No | — | 28 | — |
| `issued_on` | `date` | Sí | — | 28 | — |
| `due_on` | `date` | Sí | — | 28 | — |
| `concept_summary` | `varchar(240)` | Sí | — | 28 | — |
| `observations` | `text` | Sí | — | 28 | — |
| `operation_type` | `varchar(40)` | Sí | — | 28 | — |
| `payment_form` | `varchar(20)` | Sí | — | 28 | — |
| `payment_method` | `varchar(40)` | Sí | — | 28 | — |
| `payment_term` | `varchar(80)` | Sí | — | 28 | — |
| `payment_reference` | `varchar(120)` | Sí | — | 28 | — |
| `party_document_type` | `varchar(20)` | Sí | — | 28 | — |
| `party_document_number` | `varchar(30)` | Sí | — | 28 | — |
| `party_name` | `varchar(200)` | Sí | — | 28 | — |
| `party_email` | `varchar(254)` | Sí | — | 28 | — |
| `party_phone` | `varchar(30)` | Sí | — | 28 | — |
| `party_address` | `text` | Sí | — | 28 | — |
| `created_by_user_id` | `uuid` | No | — | 28 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 28 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 28 | — |

**Claves y restricciones:**

- `received_billing_documents_company_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `received_billing_documents_pkey`: `PRIMARY KEY (id)`
- `received_billing_documents_supplier_fkey`: `FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `received_billing_documents_company_idx`: `USING btree (company_id, status, received_on)`
- `received_billing_documents_supplier_idx`: `USING btree (supplier_id, received_on)`
- `received_billing_documents_unique`: único `USING btree (company_id, supplier_id, document_type, series, number)`

<a id="received_billing_document_lines"></a>

### received_billing_document_lines

Detalle de los comprobantes recibidos de proveedores.

**Modelo Prisma:** `ReceivedBillingDocumentLine`. **Creada en:** [20261218160000_billing_boletas](../../../backend/prisma/migrations/20261218160000_billing_boletas/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 28 | — |
| `document_id` | `uuid` | No | — | 28 | — |
| `description` | `varchar(240)` | No | — | 28 | — |
| `unit_code` | `varchar(40)` | Sí | — | 28 | — |
| `quantity` | `numeric(12,2)` | No | — | 28 | — |
| `unit_price` | `numeric(12,2)` | No | — | 28 | — |
| `tax_affectation` | `varchar(20)` | Sí | — | 28 | — |
| `tax_amount` | `numeric(14,2)` | No | `0` | 28 | — |
| `amount` | `numeric(14,2)` | No | — | 28 | — |
| `sort_order` | `integer` | No | `0` | 28 | — |

**Claves y restricciones:**

- `received_billing_document_lines_doc_fkey`: `FOREIGN KEY (document_id) REFERENCES received_billing_documents(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `received_billing_document_lines_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `received_billing_document_lines_doc_idx`: `USING btree (document_id, sort_order)`

<a id="collection_obligations"></a>

### collection_obligations

Obligación de cobranza. No se marca pagada al emitir el documento.

**Modelo Prisma:** `CollectionObligation`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `customer_id` | `uuid` | No | — | 13 | — |
| `service_id` | `uuid` | Sí | — | 13 | — |
| `document_id` | `uuid` | Sí | — | 13 | — |
| `period_label` | `varchar(40)` | Sí | — | 13 | — |
| `concept_kind` | `varchar(40)` | No | `'OTHER'::character varying` | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `original_amount` | `numeric(14,2)` | No | — | 13 | — |
| `applied_amount` | `numeric(14,2)` | No | `0` | 13 | — |
| `balance_amount` | `numeric(14,2)` | No | — | 13 | — |
| `status` | `varchar(40)` | No | `'PENDING'::character varying` | 13 | — |
| `issued_on` | `date` | Sí | — | 13 | — |
| `due_on` | `date` | Sí | — | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `updated_at` | `timestamptz` | No | — | 13 | — |

**Claves y restricciones:**

- `collection_obligations_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_obligations_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_obligations_document_id_fkey`: `FOREIGN KEY (document_id) REFERENCES billing_documents(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_obligations_pkey`: `PRIMARY KEY (id)`
- `collection_obligations_service_id_fkey`: `FOREIGN KEY (service_id) REFERENCES customer_services(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `collection_obligations_company_id_status_currency_idx`: `USING btree (company_id, status, currency)`
- `collection_obligations_customer_id_due_on_idx`: `USING btree (customer_id, due_on)`
- `collection_obligations_document_id_key`: único `USING btree (document_id)`

<a id="collection_payments"></a>

### collection_payments

Pagos aplicados a obligaciones de cobranza.

**Modelo Prisma:** `CollectionPayment`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `obligation_id` | `uuid` | No | — | 13 | — |
| `paid_on` | `date` | No | — | 13 | — |
| `amount` | `numeric(14,2)` | No | — | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `method` | `varchar(40)` | No | — | 13 | — |
| `application_kind` | `varchar(40)` | No | `'PAYMENT'::character varying` | 13 | — |
| `payer_name` | `varchar(150)` | Sí | — | 13 | — |
| `observations` | `text` | Sí | — | 13 | — |
| `idempotency_key` | `uuid` | Sí | — | 13 | — |
| `registered_by_user_id` | `uuid` | No | — | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `customer_id` | `uuid` | Sí | — | 40 | — |
| `paid_at` | `timestamptz` | Sí | — | 40 | — |
| `amount_received` | `numeric(14,2)` | Sí | — | 40 | — |
| `receiving_account_id` | `uuid` | Sí | — | 40 | — |
| `evidence_storage_key` | `varchar(400)` | Sí | — | 40 | — |
| `evidence_file_name` | `varchar(255)` | Sí | — | 40 | — |
| `evidence_mime_type` | `varchar(120)` | Sí | — | 40 | — |
| `evidence_size_bytes` | `integer` | Sí | — | 40 | — |
| `evidence_uploaded_at` | `timestamptz` | Sí | — | 40 | — |
| `status` | `varchar(40)` | No | `'CONFIRMED'::character varying` | 40 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |

**Claves y restricciones:**

- `collection_payments_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payments_customer_id_fkey`: `FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payments_obligation_id_fkey`: `FOREIGN KEY (obligation_id) REFERENCES collection_obligations(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payments_pkey`: `PRIMARY KEY (id)`
- `collection_payments_receiving_account_id_fkey`: `FOREIGN KEY (receiving_account_id) REFERENCES collection_receiving_accounts(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payments_registered_by_user_id_fkey`: `FOREIGN KEY (registered_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `collection_payments_company_id_application_kind_idx`: `USING btree (company_id, application_kind)`
- `collection_payments_company_id_idempotency_key_key`: único `USING btree (company_id, idempotency_key)`
- `collection_payments_customer_id_idx`: `USING btree (customer_id)`
- `collection_payments_obligation_id_paid_on_idx`: `USING btree (obligation_id, paid_on)`
- `collection_payments_receiving_account_id_idx`: `USING btree (receiving_account_id)`

<a id="collection_payment_charges"></a>

### collection_payment_charges

Cargos adicionales independientes asociados a un pago.

**Modelo Prisma:** `CollectionPaymentCharge`. **Creada en:** [20261224130000_collection_payment_registration](../../../backend/prisma/migrations/20261224130000_collection_payment_registration/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 40 | — |
| `payment_id` | `uuid` | No | — | 40 | — |
| `company_id` | `uuid` | No | — | 40 | — |
| `charge_type` | `varchar(40)` | No | — | 40 | — |
| `description` | `varchar(200)` | No | — | 40 | — |
| `amount` | `numeric(14,2)` | No | — | 40 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |

**Claves y restricciones:**

- `collection_payment_charges_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payment_charges_payment_id_fkey`: `FOREIGN KEY (payment_id) REFERENCES collection_payments(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_payment_charges_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `collection_payment_charges_company_id_idx`: `USING btree (company_id)`
- `collection_payment_charges_payment_id_idx`: `USING btree (payment_id)`

<a id="collection_receiving_accounts"></a>

### collection_receiving_accounts

Cuentas, cajas o canales que reciben pagos.

**Modelo Prisma:** `CollectionReceivingAccount`. **Creada en:** [20261224130000_collection_payment_registration](../../../backend/prisma/migrations/20261224130000_collection_payment_registration/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 40 | — |
| `company_id` | `uuid` | No | — | 40 | — |
| `code` | `varchar(40)` | No | — | 40 | — |
| `name` | `varchar(120)` | No | — | 40 | — |
| `account_kind` | `varchar(40)` | No | — | 40 | — |
| `accepted_methods` | `jsonb` | No | — | 40 | — |
| `requires_account` | `boolean` | No | `true` | 40 | — |
| `is_active` | `boolean` | No | `true` | 40 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |

**Claves y restricciones:**

- `collection_receiving_accounts_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_receiving_accounts_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `collection_receiving_accounts_company_id_code_key`: único `USING btree (company_id, code)`
- `collection_receiving_accounts_company_id_is_active_idx`: `USING btree (company_id, is_active)`

<a id="collection_charge_types"></a>

### collection_charge_types

Catálogo de tipos de cargos adicionales de cobranza.

**Modelo Prisma:** `CollectionChargeType`. **Creada en:** [20261224130000_collection_payment_registration](../../../backend/prisma/migrations/20261224130000_collection_payment_registration/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 40 | — |
| `company_id` | `uuid` | No | — | 40 | — |
| `code` | `varchar(40)` | No | — | 40 | — |
| `name` | `varchar(80)` | No | — | 40 | — |
| `is_active` | `boolean` | No | `true` | 40 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |
| `updated_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 40 | — |

**Claves y restricciones:**

- `collection_charge_types_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `collection_charge_types_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `collection_charge_types_company_id_code_key`: único `USING btree (company_id, code)`
- `collection_charge_types_company_id_is_active_idx`: `USING btree (company_id, is_active)`

<a id="cash_handovers"></a>

### cash_handovers

Rendición de efectivo / visto bueno operativo.

**Modelo Prisma:** `CashHandover`. **Creada en:** [20261214150000_sprint3_billing_collections](../../../backend/prisma/migrations/20261214150000_sprint3_billing_collections/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 13 | — |
| `company_id` | `uuid` | No | — | 13 | — |
| `handed_over_on` | `date` | No | — | 13 | — |
| `currency` | `varchar(3)` | No | — | 13 | — |
| `amount` | `numeric(14,2)` | No | — | 13 | — |
| `handed_by_label` | `varchar(150)` | No | — | 13 | — |
| `approved_by_label` | `varchar(150)` | Sí | — | 13 | — |
| `status` | `varchar(40)` | No | `'PENDING'::character varying` | 13 | — |
| `observations` | `text` | Sí | — | 13 | — |
| `created_by_user_id` | `uuid` | No | — | 13 | — |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | 13 | — |
| `updated_at` | `timestamptz` | No | — | 13 | — |

**Claves y restricciones:**

- `cash_handovers_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `cash_handovers_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `cash_handovers_company_id_handed_over_on_idx`: `USING btree (company_id, handed_over_on)`

## 9. Centro de actividad y notificaciones

<a id="activities"></a>

### activities

Programación del Centro de actividad (recordatorios y avisos).

**Modelo Prisma:** `Activity`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `company_id` | `uuid` | No | — | 23 | — |
| `title` | `varchar(200)` | No | — | 23 | — |
| `description` | `text` | Sí | — | 23 | — |
| `category` | `varchar(40)` | No | `'MANUAL'::character varying` | 23 | — |
| `priority` | `varchar(20)` | No | `'NORMAL'::character varying` | 23 | — |
| `start_at` | `timestamptz` | No | — | 23 | — |
| `all_day` | `boolean` | No | `false` | 23 | — |
| `timezone` | `varchar(64)` | No | `'America/Lima'::character varying` | 23 | — |
| `recurrence_rule` | `varchar(40)` | No | `'NONE'::character varying` | 23 | — |
| `recurrence_until` | `date` | Sí | — | 23 | — |
| `responsible_area_id` | `uuid` | Sí | — | 23 | — |
| `responsible_area_label` | `varchar(120)` | Sí | — | 23 | — |
| `audience_type` | `varchar(20)` | No | `'STAFF'::character varying` | 23 | — |
| `recipient_mode` | `varchar(20)` | No | `'INDIVIDUAL'::character varying` | 23 | — |
| `segment_resolution` | `varchar(20)` | No | `'FIXED'::character varying` | 23 | — |
| `source_type` | `varchar(20)` | No | `'MANUAL'::character varying` | 23 | — |
| `source_module` | `varchar(40)` | Sí | — | 23 | — |
| `source_record_id` | `uuid` | Sí | — | 23 | — |
| `source_record_label` | `varchar(200)` | Sí | — | 23 | — |
| `source_scope` | `varchar(20)` | No | `'NONE'::character varying` | 23 | — |
| `source_filters_json` | `jsonb` | No | `'{}'::jsonb` | 23 | — |
| `recipient_filters_json` | `jsonb` | No | `'{}'::jsonb` | 23 | — |
| `status` | `varchar(20)` | No | `'PENDING'::character varying` | 23 | — |
| `email_subject` | `varchar(250)` | Sí | — | 23 | — |
| `created_by_user_id` | `uuid` | No | — | 23 | — |
| `updated_by_user_id` | `uuid` | Sí | — | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |
| `updated_at` | `timestamptz` | No | `now()` | 23 | — |
| `deleted_at` | `timestamptz` | Sí | — | 23 | — |

**Claves y restricciones:**

- `activities_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `activities_created_by_user_id_fkey`: `FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `activities_pkey`: `PRIMARY KEY (id)`
- `activities_responsible_area_id_fkey`: `FOREIGN KEY (responsible_area_id) REFERENCES company_areas(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- `activities_updated_by_user_id_fkey`: `FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `activities_category_idx`: `USING btree (category)`
- `activities_company_start_idx`: `USING btree (company_id, start_at)`
- `activities_company_status_idx`: `USING btree (company_id, status)`
- `activities_deleted_at_idx`: `USING btree (deleted_at)`

<a id="activity_recipients"></a>

### activity_recipients

Destinatarios de una actividad.

**Modelo Prisma:** `ActivityRecipient`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `activity_id` | `uuid` | No | — | 23 | — |
| `recipient_type` | `varchar(20)` | No | — | 23 | — |
| `recipient_id` | `uuid` | Sí | — | 23 | — |
| `display_name` | `varchar(200)` | No | — | 23 | — |
| `email` | `varchar(254)` | Sí | — | 23 | — |
| `role_label` | `varchar(120)` | Sí | — | 23 | — |
| `area_label` | `varchar(120)` | Sí | — | 23 | — |
| `delivery_status` | `varchar(20)` | No | `'PENDING'::character varying` | 23 | — |
| `read_at` | `timestamptz` | Sí | — | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |

**Claves y restricciones:**

- `activity_recipients_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `activity_recipients_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `activity_recipients_activity_idx`: `USING btree (activity_id)`
- `activity_recipients_lookup_idx`: `USING btree (recipient_type, recipient_id)`

<a id="activity_segments"></a>

### activity_segments

Segmentos de destinatarios de una actividad.

**Modelo Prisma:** `ActivitySegment`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `activity_id` | `uuid` | No | — | 23 | — |
| `target_type` | `varchar(20)` | No | — | 23 | — |
| `module` | `varchar(40)` | Sí | — | 23 | — |
| `scope_type` | `varchar(20)` | No | — | 23 | — |
| `filters_json` | `jsonb` | No | `'{}'::jsonb` | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |

**Claves y restricciones:**

- `activity_segments_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `activity_segments_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `activity_segments_activity_idx`: `USING btree (activity_id)`

<a id="activity_channels"></a>

### activity_channels

Canales de comunicación de una actividad.

**Modelo Prisma:** `ActivityChannel`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `activity_id` | `uuid` | No | — | 23 | — |
| `channel_type` | `varchar(20)` | No | — | 23 | — |
| `enabled` | `boolean` | No | `true` | 23 | — |
| `configuration_json` | `jsonb` | No | `'{}'::jsonb` | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |

**Claves y restricciones:**

- `activity_channels_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `activity_channels_pkey`: `PRIMARY KEY (id)`
- `activity_channels_unique`: `UNIQUE (activity_id, channel_type)`

<a id="activity_reminders"></a>

### activity_reminders

Recordatorios programados de una actividad.

**Modelo Prisma:** `ActivityReminder`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `activity_id` | `uuid` | No | — | 23 | — |
| `lead_minutes` | `integer` | No | — | 23 | — |
| `scheduled_at` | `timestamptz` | No | — | 23 | — |
| `status` | `varchar(20)` | No | `'SCHEDULED'::character varying` | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |

**Claves y restricciones:**

- `activity_reminders_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `activity_reminders_pkey`: `PRIMARY KEY (id)`

**Índices adicionales:**

- `activity_reminders_activity_idx`: `USING btree (activity_id)`
- `activity_reminders_schedule_idx`: `USING btree (status, scheduled_at)`

<a id="activity_notification_deliveries"></a>

### activity_notification_deliveries

Entregas de notificaciones de actividades.

**Modelo Prisma:** `ActivityNotificationDelivery`. **Creada en:** [20261217190000_activity_center](../../../backend/prisma/migrations/20261217190000_activity_center/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 23 | — |
| `activity_id` | `uuid` | No | — | 23 | — |
| `recipient_id` | `uuid` | Sí | — | 23 | — |
| `reminder_id` | `uuid` | Sí | — | 23 | — |
| `channel` | `varchar(20)` | No | — | 23 | — |
| `scheduled_at` | `timestamptz` | No | — | 23 | — |
| `sent_at` | `timestamptz` | Sí | — | 23 | — |
| `status` | `varchar(20)` | No | `'SCHEDULED'::character varying` | 23 | — |
| `attempts` | `integer` | No | `0` | 23 | — |
| `error_message` | `text` | Sí | — | 23 | — |
| `idempotency_key` | `varchar(120)` | No | — | 23 | — |
| `created_at` | `timestamptz` | No | `now()` | 23 | — |

**Claves y restricciones:**

- `activity_notification_deliveries_activity_id_fkey`: `FOREIGN KEY (activity_id) REFERENCES activities(id) ON UPDATE RESTRICT ON DELETE CASCADE`
- `activity_notification_deliveries_idempotency`: `UNIQUE (idempotency_key)`
- `activity_notification_deliveries_pkey`: `PRIMARY KEY (id)`
- `activity_notification_deliveries_recipient_id_fkey`: `FOREIGN KEY (recipient_id) REFERENCES activity_recipients(id) ON UPDATE RESTRICT ON DELETE SET NULL`
- `activity_notification_deliveries_reminder_id_fkey`: `FOREIGN KEY (reminder_id) REFERENCES activity_reminders(id) ON UPDATE RESTRICT ON DELETE SET NULL`

**Índices adicionales:**

- `activity_deliveries_activity_idx`: `USING btree (activity_id)`
- `activity_deliveries_schedule_idx`: `USING btree (status, scheduled_at)`

<a id="user_notifications"></a>

### user_notifications

Notificaciones individuales de los usuarios.

**Modelo Prisma:** `UserNotification`. **Creada en:** [20261217213000_user_notifications](../../../backend/prisma/migrations/20261217213000_user_notifications/migration.sql).

| Columna | Tipo | Nulo | Valor predeterminado | Origen | Descripción |
|---|---|---|---|---:|---|
| `id` | `uuid` | No | `gen_random_uuid()` | 26 | — |
| `company_id` | `uuid` | Sí | — | 26 | — |
| `recipient_user_id` | `uuid` | No | — | 26 | — |
| `event_type` | `varchar(80)` | No | — | 26 | — |
| `category` | `varchar(40)` | No | — | 26 | — |
| `title` | `varchar(200)` | No | — | 26 | — |
| `message` | `text` | No | — | 26 | — |
| `source_module` | `varchar(40)` | No | — | 26 | — |
| `entity_type` | `varchar(80)` | Sí | — | 26 | — |
| `entity_id` | `uuid` | Sí | — | 26 | — |
| `priority` | `varchar(20)` | No | `'normal'::character varying` | 26 | — |
| `is_read` | `boolean` | No | `false` | 26 | — |
| `read_at` | `timestamptz` | Sí | — | 26 | — |
| `source_audit_id` | `uuid` | Sí | — | 26 | — |
| `created_at` | `timestamptz` | No | `now()` | 26 | — |

**Claves y restricciones:**

- `user_notifications_company_id_fkey`: `FOREIGN KEY (company_id) REFERENCES companies(id) ON UPDATE RESTRICT ON DELETE RESTRICT`
- `user_notifications_pkey`: `PRIMARY KEY (id)`
- `user_notifications_recipient_user_id_fkey`: `FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT`

**Índices adicionales:**

- `user_notifications_audit_recipient_uidx`: único `USING btree (source_audit_id, recipient_user_id) WHERE (source_audit_id IS NOT NULL)`
- `user_notifications_company_idx`: `USING btree (company_id, created_at DESC)`
- `user_notifications_recipient_created_idx`: `USING btree (recipient_user_id, created_at DESC)`
- `user_notifications_recipient_read_idx`: `USING btree (recipient_user_id, is_read, created_at DESC)`

## Tablas retiradas

| Tabla | Creada en | Eliminada en |
|---|---|---|
| `report_files` | `20261217193000_reports_module` | `20261225173000_remove_reports_module` |
| `report_executions` | `20261217193000_reports_module` | `20261225173000_remove_reports_module` |
| `report_templates` | `20261217193000_reports_module` | `20261225173000_remove_reports_module` |
| `report_exports` | `20261214120000_sprint2_close_and_ops_modules` | `20261225173000_remove_reports_module` |

La tabla interna `_prisma_migrations` no se incluye en el diccionario funcional.
