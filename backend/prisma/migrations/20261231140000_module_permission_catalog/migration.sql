-- Catálogo de permisos por módulo. No concede eliminación a cuentas existentes.

UPDATE permissions SET name = 'Consultar inicio' WHERE code = 'home.view';
UPDATE permissions SET name = 'Consultar dashboard' WHERE code = 'dashboard.view';
UPDATE permissions SET name = 'Administrar clientes (registrar y editar)' WHERE code = 'customers.manage';
UPDATE permissions SET name = 'Consultar catálogo de servicios' WHERE code = 'services.view';
UPDATE permissions SET name = 'Administrar servicios (registrar y editar)' WHERE code = 'services.manage';
UPDATE permissions SET name = 'Administrar contratos (registrar y editar)' WHERE code = 'contracts.manage';
UPDATE permissions SET name = 'Consultar flujos', action = 'view' WHERE code = 'flow_templates.view';
UPDATE permissions SET name = 'Editar flujos', action = 'edit' WHERE code = 'flow_templates.manage';
UPDATE permissions SET name = 'Administrar personal (registrar y editar)' WHERE code = 'employees.manage';
UPDATE permissions SET name = 'Consultar tareas' WHERE code = 'work_orders.view';
UPDATE permissions SET name = 'Administrar tareas (registrar y editar)' WHERE code = 'work_orders.manage';
UPDATE permissions SET name = 'Editar nodos', action = 'edit' WHERE code = 'network_nodes.manage';
UPDATE permissions SET name = 'Administrar proveedores (registrar y editar)' WHERE code = 'suppliers.manage';
UPDATE permissions SET name = 'Editar registros de cobranza', action = 'edit' WHERE code = 'collections.manage';
UPDATE permissions SET name = 'Consultar centro de actividad' WHERE code = 'notifications.view';
UPDATE permissions SET name = 'Editar integraciones', action = 'edit' WHERE code = 'integrations.manage';
UPDATE permissions SET name = 'Editar empresas', action = 'edit' WHERE code = 'companies.manage';
UPDATE permissions SET name = 'Consultar usuarios web' WHERE code = 'users.view';
UPDATE permissions SET name = 'Editar usuarios web', action = 'edit' WHERE code = 'users.manage';
UPDATE permissions SET name = 'Consultar usuarios móviles' WHERE code = 'users.mobile.view';
UPDATE permissions SET name = 'Permitir acceso a SIGO' WHERE code = 'mobile.access';

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, v.code, v.name, v.action
FROM modules m
CROSS JOIN (
  VALUES
    ('commercial', 'customers.delete', 'Eliminar clientes', 'delete'),
    ('commercial', 'services.records.view', 'Consultar servicios', 'view'),
    ('commercial', 'services.delete', 'Eliminar servicios', 'delete'),
    ('commercial', 'contracts.delete', 'Eliminar contratos', 'delete'),
    ('commercial', 'flow_templates.delete', 'Eliminar flujos', 'delete'),
    ('commercial', 'contract_followups.view', 'Consultar seguimientos', 'view'),
    ('commercial', 'contract_followups.edit', 'Editar seguimientos', 'edit'),
    ('commercial', 'contract_followups.delete', 'Eliminar seguimientos', 'delete'),
    ('operations', 'employees.delete', 'Eliminar personal', 'delete'),
    ('operations', 'work_orders.summary.view', 'Ver resumen', 'view'),
    ('operations', 'work_orders.tasks.view', 'Ver tareas', 'view'),
    ('operations', 'work_orders.delete', 'Eliminar tareas', 'delete'),
    ('operations', 'work_orders.followup.view', 'Ver seguimiento de tareas', 'view'),
    ('operations', 'work_orders.followup.records.view', 'Consultar seguimiento de tareas', 'view'),
    ('operations', 'work_orders.followup.manage', 'Administrar seguimiento de tareas (registrar y editar)', 'manage'),
    ('operations', 'work_orders.followup.delete', 'Eliminar seguimiento de tareas', 'delete'),
    ('logistics', 'warehouse.summary.view', 'Ver resumen', 'view'),
    ('logistics', 'warehouse.products.view', 'Ver productos', 'view'),
    ('logistics', 'warehouse.movements.view', 'Ver movimientos', 'view'),
    ('logistics', 'warehouse.products.records.view', 'Consultar productos', 'view'),
    ('logistics', 'warehouse.products.manage', 'Administrar productos (registrar y editar)', 'manage'),
    ('logistics', 'warehouse.products.delete', 'Eliminar productos', 'delete'),
    ('logistics', 'warehouse.movements.records.view', 'Consultar movimientos', 'view'),
    ('logistics', 'warehouse.movements.manage', 'Administrar movimientos (registrar y editar)', 'manage'),
    ('logistics', 'warehouse.movements.delete', 'Eliminar movimientos', 'delete'),
    ('network', 'network.summary.view', 'Ver resumen de infraestructura', 'view'),
    ('network', 'network_nodes.records.view', 'Consultar nodos', 'view'),
    ('network', 'network_nodes.delete', 'Eliminar nodos', 'delete'),
    ('finance', 'suppliers.delete', 'Eliminar proveedores', 'delete'),
    ('finance', 'billing.issued.view', 'Ver emitidos', 'view'),
    ('finance', 'billing.issued.records.view', 'Consultar comprobantes emitidos', 'view'),
    ('finance', 'billing.issued.edit', 'Editar comprobantes emitidos', 'edit'),
    ('finance', 'billing.issued.delete', 'Eliminar comprobantes emitidos', 'delete'),
    ('finance', 'billing.received.view', 'Ver recibidos', 'view'),
    ('finance', 'billing.received.records.view', 'Consultar comprobantes recibidos', 'view'),
    ('finance', 'billing.received.edit', 'Editar comprobantes recibidos', 'edit'),
    ('finance', 'billing.received.delete', 'Eliminar comprobantes recibidos', 'delete'),
    ('finance', 'collections.delete', 'Eliminar registros de cobranza', 'delete'),
    ('control', 'integrations.delete', 'Eliminar integraciones', 'delete'),
    ('administration', 'companies.delete', 'Eliminar empresas', 'delete'),
    ('administration', 'users.delete', 'Eliminar usuarios web', 'delete'),
    ('administration', 'users.mobile.manage', 'Editar usuarios móviles', 'edit'),
    ('administration', 'users.mobile.delete', 'Eliminar usuarios móviles', 'delete')
) AS v(module_code, code, name, action)
WHERE m.code = v.module_code
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

-- Conserva la consulta equivalente en roles que ya tenían la clave amplia. No concede eliminación.
INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT rp.role_id, np.id, true
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id
JOIN permissions np ON np.code = CASE op.code
  WHEN 'services.view' THEN 'services.records.view'
  WHEN 'contracts.view' THEN 'contract_followups.view'
  WHEN 'work_orders.view' THEN 'work_orders.summary.view'
  WHEN 'warehouse.view' THEN 'warehouse.summary.view'
  WHEN 'billing.view' THEN 'billing.issued.view'
  WHEN 'network_nodes.view' THEN 'network.summary.view'
  ELSE NULL
END
WHERE rp.is_granted = true
  AND np.code IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions existing
    WHERE existing.role_id = rp.role_id AND existing.permission_id = np.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT rp.role_id, np.id, true
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id AND op.code = 'work_orders.view'
JOIN permissions np ON np.code IN ('work_orders.tasks.view', 'work_orders.followup.view', 'work_orders.followup.records.view')
WHERE rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions existing
    WHERE existing.role_id = rp.role_id AND existing.permission_id = np.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT rp.role_id, np.id, true
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id AND op.code = 'warehouse.view'
JOIN permissions np ON np.code IN ('warehouse.products.view', 'warehouse.movements.view', 'warehouse.products.records.view', 'warehouse.movements.records.view')
WHERE rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions existing
    WHERE existing.role_id = rp.role_id AND existing.permission_id = np.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT rp.role_id, np.id, true
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id AND op.code = 'billing.view'
JOIN permissions np ON np.code IN ('billing.issued.records.view', 'billing.received.view', 'billing.received.records.view')
WHERE rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions existing
    WHERE existing.role_id = rp.role_id AND existing.permission_id = np.id
  );

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT rp.role_id, np.id, true
FROM role_permissions rp
JOIN permissions op ON op.id = rp.permission_id AND op.code = 'network_nodes.view'
JOIN permissions np ON np.code = 'network_nodes.records.view'
WHERE rp.is_granted = true
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions existing
    WHERE existing.role_id = rp.role_id AND existing.permission_id = np.id
  );
