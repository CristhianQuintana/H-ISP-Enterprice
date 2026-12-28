-- Extiende proveedores, servicios, contactos y cuentas para el módulo de Proveedores.

ALTER TABLE "suppliers"
  ADD COLUMN IF NOT EXISTS "person_type" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "country_code" VARCHAR(2) DEFAULT 'PE',
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "billing_frequency" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "due_day" INTEGER,
  ADD COLUMN IF NOT EXISTS "invoice_email" VARCHAR(254),
  ADD COLUMN IF NOT EXISTS "payment_reference" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "support_hours" TEXT,
  ADD COLUMN IF NOT EXISTS "support_procedure" TEXT,
  ADD COLUMN IF NOT EXISTS "created_by_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "updated_by_user_id" UUID;

UPDATE "suppliers"
SET "status" = CASE WHEN "is_active" THEN 'ACTIVE' ELSE 'INACTIVE' END
WHERE "status" IS NULL OR "status" = 'ACTIVE';

CREATE INDEX IF NOT EXISTS "suppliers_company_id_tax_id_idx" ON "suppliers"("company_id", "tax_id");
CREATE INDEX IF NOT EXISTS "suppliers_company_id_status_idx" ON "suppliers"("company_id", "status");

ALTER TABLE "supplier_services"
  ADD COLUMN IF NOT EXISTS "subnet_mask" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "circuit_id" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "additional_identifier" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "billing_frequency" VARCHAR(40);

CREATE INDEX IF NOT EXISTS "supplier_services_company_id_status_idx" ON "supplier_services"("company_id", "status");

ALTER TABLE "supplier_contacts"
  ADD COLUMN IF NOT EXISTS "role" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "is_primary" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "supplier_bank_accounts"
  ADD COLUMN IF NOT EXISTS "swift" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "payment_instructions" TEXT,
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
