DELETE FROM user_permission_grants
WHERE permission_code IN ('reports.view', 'reports.export');

DELETE FROM role_permissions
WHERE permission_id IN (
  SELECT id FROM permissions WHERE code IN ('reports.view', 'reports.export')
);

DELETE FROM permissions
WHERE code IN ('reports.view', 'reports.export');

DROP TABLE IF EXISTS report_files;
DROP TABLE IF EXISTS report_executions;
DROP TABLE IF EXISTS report_templates;
DROP TABLE IF EXISTS report_exports;
