-- El Administrador general debe conservar todos los permisos web del catálogo,
-- incluida la eliminación de registros de cobranza.

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
CROSS JOIN permissions p
WHERE r.code = 'general_administrator'
  AND p.code NOT IN (
    'mobile.access',
    'mobile.tasks.read',
    'mobile.tasks.update',
    'mobile.installations.read',
    'mobile.installations.register',
    'mobile.installations.verify',
    'mobile.inventory.read',
    'mobile.inventory.entry',
    'mobile.inventory.edit',
    'mobile.inventory.exit',
    'mobile.inventory.transfer',
    'mobile.evidence.capture',
    'mobile.sync.execute',
    'mobile.admin.staff.view',
    'mobile.admin.staff.manage',
    'mobile.admin.tasks.view',
    'mobile.admin.tasks.manage',
    'mobile.admin.inventory.view',
    'mobile.admin.inventory.manage',
    'mobile.admin.operations.view'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM role_permissions existing
    WHERE existing.role_id = r.id AND existing.permission_id = p.id
  );

UPDATE role_permissions rp
SET is_granted = true
FROM roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.code = 'general_administrator'
  AND rp.is_granted = false
  AND p.code NOT IN (
    'mobile.access',
    'mobile.tasks.read',
    'mobile.tasks.update',
    'mobile.installations.read',
    'mobile.installations.register',
    'mobile.installations.verify',
    'mobile.inventory.read',
    'mobile.inventory.entry',
    'mobile.inventory.edit',
    'mobile.inventory.exit',
    'mobile.inventory.transfer',
    'mobile.evidence.capture',
    'mobile.sync.execute',
    'mobile.admin.staff.view',
    'mobile.admin.staff.manage',
    'mobile.admin.tasks.view',
    'mobile.admin.tasks.manage',
    'mobile.admin.inventory.view',
    'mobile.admin.inventory.manage',
    'mobile.admin.operations.view'
  );
