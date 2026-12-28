-- Modalidades de proveedor registrado y externo en el registro administrativo de servicios.
ALTER TABLE "company_service_records"
  ALTER COLUMN "supplier_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "provider_type" VARCHAR(20) NOT NULL DEFAULT 'REGISTERED',
  ADD COLUMN IF NOT EXISTS "external_document_type" VARCHAR(8),
  ADD COLUMN IF NOT EXISTS "external_document_number" VARCHAR(11),
  ADD COLUMN IF NOT EXISTS "external_provider_name" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "external_provider_status" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "external_lookup_source" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "external_lookup_at" TIMESTAMPTZ(6);

UPDATE "company_service_records"
SET "provider_type" = 'REGISTERED'
WHERE "supplier_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "company_service_records_company_id_provider_type_idx"
  ON "company_service_records" ("company_id", "provider_type");

ALTER TABLE "company_service_records"
  DROP CONSTRAINT IF EXISTS "company_service_records_provider_integrity";

ALTER TABLE "company_service_records"
  ADD CONSTRAINT "company_service_records_provider_integrity" CHECK (
    (
      "provider_type" = 'REGISTERED'
      AND "supplier_id" IS NOT NULL
      AND "external_document_type" IS NULL
      AND "external_document_number" IS NULL
      AND "external_provider_name" IS NULL
    )
    OR (
      "provider_type" = 'EXTERNAL'
      AND "supplier_id" IS NULL
      AND "external_document_type" IN ('RUC', 'DNI')
      AND "external_document_number" IS NOT NULL
      AND "external_provider_name" IS NOT NULL
    )
  );
