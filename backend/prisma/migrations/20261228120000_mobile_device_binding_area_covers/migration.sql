-- Portada de área organizacional. El archivo vive en disco; aquí solo la referencia.
ALTER TABLE "company_areas"
  ADD COLUMN "cover_image_path" TEXT,
  ADD COLUMN "cover_image_mime_type" VARCHAR(100),
  ADD COLUMN "cover_image_updated_at" TIMESTAMPTZ(6);

-- Fechas de acceso de la autorización móvil.
ALTER TABLE "mobile_app_accesses"
  ADD COLUMN "first_access_at" TIMESTAMPTZ(6),
  ADD COLUMN "last_access_at" TIMESTAMPTZ(6);

ALTER TABLE "mobile_app_accesses"
  ALTER COLUMN "status" SET DEFAULT 'PENDING_BINDING';

UPDATE "mobile_app_accesses"
SET "status" = 'DISABLED'
WHERE "status" = 'SUSPENDED';

UPDATE "mobile_app_accesses" AS access
SET "status" = 'LINKED'
WHERE access."status" = 'AUTHORIZED'
  AND EXISTS (
    SELECT 1
    FROM "enrolled_devices" AS device
    WHERE device."user_id" = access."user_id"
      AND device."status" = 'ACTIVE'
  );

UPDATE "mobile_app_accesses"
SET "status" = 'PENDING_BINDING'
WHERE "status" IN ('PENDING', 'AUTHORIZED');

ALTER TABLE "mobile_app_accesses"
  ADD CONSTRAINT "mobile_app_accesses_status_check"
  CHECK ("status" IN ('PENDING_BINDING', 'LINKED', 'DISABLED', 'BLOCKED'));

-- El dispositivo se asocia a la autorización móvil, no a la ficha general del empleado.
ALTER TABLE "enrolled_devices"
  ADD COLUMN "mobile_access_id" UUID,
  ADD COLUMN "mac_address" VARCHAR(40),
  ADD COLUMN "last_seen_at" TIMESTAMPTZ(6);

UPDATE "enrolled_devices" AS device
SET "mobile_access_id" = access."id"
FROM "mobile_app_accesses" AS access
WHERE access."user_id" = device."user_id"
  AND device."mobile_access_id" IS NULL;

ALTER TABLE "enrolled_devices"
  ADD CONSTRAINT "enrolled_devices_mobile_access_id_fkey"
  FOREIGN KEY ("mobile_access_id") REFERENCES "mobile_app_accesses"("id")
  ON DELETE SET NULL ON UPDATE RESTRICT;

CREATE INDEX "enrolled_devices_mobile_access_id_status_idx"
  ON "enrolled_devices" ("mobile_access_id", "status");

CREATE UNIQUE INDEX "enrolled_devices_one_active_per_access"
  ON "enrolled_devices" ("mobile_access_id")
  WHERE "status" = 'ACTIVE' AND "mobile_access_id" IS NOT NULL;
