ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "internal_notifications_enabled" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "whatsapp_sessions"
  ADD COLUMN IF NOT EXISTS "code" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "usage_label" VARCHAR(120) NOT NULL DEFAULT 'Uso general',
  ADD COLUMN IF NOT EXISTS "area_id" UUID,
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "pairing_state" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "last_connected_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "last_activity_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "pairing_expires_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "created_by" UUID,
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ(6);

WITH numbered AS (
  SELECT
    session."id",
    session."company_id",
    ROW_NUMBER() OVER (PARTITION BY session."company_id" ORDER BY session."created_at", session."id") AS seq
  FROM "whatsapp_sessions" AS session
)
UPDATE "whatsapp_sessions" AS session
SET "code" = 'WA-' || company."code" || '-' || LPAD(numbered.seq::text, 3, '0')
FROM numbered
JOIN "companies" AS company ON company."id" = numbered."company_id"
WHERE session."id" = numbered."id"
  AND session."code" IS NULL;

UPDATE "whatsapp_sessions"
SET "code" = 'WA-LEGACY-' || REPLACE("id"::text, '-', '')
WHERE "code" IS NULL;

ALTER TABLE "whatsapp_sessions"
  ALTER COLUMN "code" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_sessions_code_key" ON "whatsapp_sessions"("code");
CREATE INDEX IF NOT EXISTS "whatsapp_sessions_phone_e164_idx" ON "whatsapp_sessions"("phone_e164");
CREATE INDEX IF NOT EXISTS "whatsapp_sessions_area_id_idx" ON "whatsapp_sessions"("area_id");

CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_sessions_active_phone_key"
  ON "whatsapp_sessions"("phone_e164")
  WHERE "phone_e164" IS NOT NULL
    AND "deleted_at" IS NULL
    AND "status" IN ('PENDING', 'CONNECTING', 'CONNECTED');

ALTER TABLE "whatsapp_sessions"
  ADD CONSTRAINT "whatsapp_sessions_area_id_fkey"
  FOREIGN KEY ("area_id") REFERENCES "company_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "whatsapp_sessions"
  ADD CONSTRAINT "whatsapp_sessions_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE IF NOT EXISTS "whatsapp_auth_states" (
  "session_id" UUID NOT NULL,
  "creds_cipher" TEXT NOT NULL,
  "keys_cipher" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "whatsapp_auth_states_pkey" PRIMARY KEY ("session_id"),
  CONSTRAINT "whatsapp_auth_states_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE CASCADE ON UPDATE RESTRICT
);

INSERT INTO "platform_settings" ("id", "setting_key", "setting_value", "updated_at")
SELECT gen_random_uuid(), 'platform.timezone', '{"iana":"America/Lima"}'::jsonb, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "platform_settings" WHERE "setting_key" = 'platform.timezone');

INSERT INTO "platform_settings" ("id", "setting_key", "setting_value", "updated_at")
SELECT gen_random_uuid(), 'platform.language', '{"locale":"es"}'::jsonb, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "platform_settings" WHERE "setting_key" = 'platform.language');

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'integrations.view', 'Consultar integraciones', 'view'
FROM modules m
WHERE m.code = 'control'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'integrations.view');

INSERT INTO permissions (id, module_id, code, name, action)
SELECT gen_random_uuid(), m.id, 'integrations.manage', 'Administrar integraciones', 'manage'
FROM modules m
WHERE m.code = 'control'
  AND NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = 'integrations.manage');

INSERT INTO role_permissions (role_id, permission_id, is_granted)
SELECT r.id, p.id, true
FROM roles r
CROSS JOIN permissions p
WHERE r.code IN ('general_administrator', 'administrator')
  AND p.code IN ('integrations.view', 'integrations.manage')
  AND NOT EXISTS (
    SELECT 1
    FROM role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
