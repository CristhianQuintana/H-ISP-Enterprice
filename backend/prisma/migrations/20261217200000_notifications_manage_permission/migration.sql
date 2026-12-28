INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'notifications.manage', 'Administrar centro de actividad', 'manage'
FROM modules m
WHERE m.code = 'control'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'notifications.manage');

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
CROSS JOIN permissions p
WHERE r.code IN ('general_administrator', 'administrator')
  AND p.code = 'notifications.manage'
  AND NOT EXISTS (
    SELECT 1
    FROM role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
