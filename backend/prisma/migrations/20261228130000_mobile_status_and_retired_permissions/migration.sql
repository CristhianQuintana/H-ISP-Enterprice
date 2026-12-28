-- Compatibilidad: Deshabilitado pasa a Bloqueado, el estado visible del formulario.
UPDATE "mobile_app_accesses"
SET "status" = 'BLOCKED'
WHERE "status" IN ('DISABLED', 'SUSPENDED');

-- Los permisos retirados del formulario dejan de concederse en autorizaciones móviles.
-- No se tocan concesiones de usuarios web que no tengan acceso a H-ISP App.
DELETE FROM "user_permission_grants"
WHERE "permission_code" IN (
  'mobile.tasks.read',
  'mobile.tasks.update',
  'mobile.installations.read',
  'mobile.installations.register',
  'mobile.evidence.capture',
  'mobile.sync.execute'
)
AND "user_id" IN (SELECT "user_id" FROM "mobile_app_accesses");
