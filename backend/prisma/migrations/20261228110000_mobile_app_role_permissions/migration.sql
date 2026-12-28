-- Rol de H-ISP App en la autorización móvil. Independiente del cargo laboral y de los roles web.
ALTER TABLE "mobile_app_accesses"
  ADD COLUMN "app_role" VARCHAR(20) NOT NULL DEFAULT 'TECHNICIAN';

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_app_role_check"
  CHECK ("app_role" IN ('TECHNICIAN', 'ADMINISTRATOR'));

-- Permisos nuevos de la aplicación. Los códigos de entrada y salida se conservan.
INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, v.code, v.name, v.action
FROM modules m
CROSS JOIN (
  VALUES
    ('mobile.inventory.edit', 'Editar equipos', 'manage'),
    ('mobile.admin.staff.view', 'Consultar personal autorizado', 'view'),
    ('mobile.admin.staff.manage', 'Administrar personal autorizado', 'manage'),
    ('mobile.admin.tasks.view', 'Consultar tareas e instalaciones', 'view'),
    ('mobile.admin.tasks.manage', 'Gestionar tareas e instalaciones', 'manage'),
    ('mobile.admin.inventory.view', 'Consultar inventario y movimientos', 'view'),
    ('mobile.admin.inventory.manage', 'Administrar inventario y movimientos', 'manage'),
    ('mobile.admin.operations.view', 'Consultar información operativa', 'view')
) AS v(code, name, action)
WHERE m.code = 'administration'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

UPDATE permissions SET name = 'Registrar entrada de equipos' WHERE code = 'mobile.inventory.entry';
UPDATE permissions SET name = 'Registrar salida de equipos' WHERE code = 'mobile.inventory.exit';
UPDATE permissions SET name = 'Permitir acceso a H-ISP App' WHERE code = 'mobile.access';

-- mobile.profile.read no tiene comprobación en otros módulos. Se retiran asignaciones y catálogo.
DELETE FROM user_permission_grants WHERE permission_code = 'mobile.profile.read';

DELETE FROM user_permission_overrides
WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'mobile.profile.read');

DELETE FROM role_permissions
WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'mobile.profile.read');

DELETE FROM permissions WHERE code = 'mobile.profile.read';
