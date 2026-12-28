-- Registro de pago de cliente: datetime, importes separados, cuentas receptoras, conceptos y evidencia.

ALTER TABLE "collection_payments"
  ADD COLUMN IF NOT EXISTS "customer_id" UUID,
  ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "amount_received" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "receiving_account_id" UUID,
  ADD COLUMN IF NOT EXISTS "evidence_storage_key" VARCHAR(400),
  ADD COLUMN IF NOT EXISTS "evidence_file_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "evidence_mime_type" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "evidence_size_bytes" INTEGER,
  ADD COLUMN IF NOT EXISTS "evidence_uploaded_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "status" VARCHAR(40) NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "collection_payments" AS payment
SET "customer_id" = obligation."customer_id"
FROM "collection_obligations" AS obligation
WHERE payment."obligation_id" = obligation."id"
  AND payment."customer_id" IS NULL;

UPDATE "collection_payments"
SET "amount_received" = "amount"
WHERE "amount_received" IS NULL;

UPDATE "collection_payments"
SET "paid_at" = ("paid_on"::timestamp AT TIME ZONE 'UTC')
WHERE "paid_at" IS NULL;

CREATE INDEX IF NOT EXISTS "collection_payments_customer_id_idx"
  ON "collection_payments"("customer_id");

ALTER TABLE "collection_payments"
  ADD CONSTRAINT "collection_payments_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_payments"
  ADD CONSTRAINT "collection_payments_registered_by_user_id_fkey"
  FOREIGN KEY ("registered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE IF NOT EXISTS "collection_receiving_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "account_kind" VARCHAR(40) NOT NULL,
  "accepted_methods" JSONB NOT NULL,
  "requires_account" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collection_receiving_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "collection_receiving_accounts_company_id_code_key"
  ON "collection_receiving_accounts"("company_id", "code");
CREATE INDEX IF NOT EXISTS "collection_receiving_accounts_company_id_is_active_idx"
  ON "collection_receiving_accounts"("company_id", "is_active");

ALTER TABLE "collection_receiving_accounts"
  ADD CONSTRAINT "collection_receiving_accounts_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_payments"
  ADD CONSTRAINT "collection_payments_receiving_account_id_fkey"
  FOREIGN KEY ("receiving_account_id") REFERENCES "collection_receiving_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX IF NOT EXISTS "collection_payments_receiving_account_id_idx"
  ON "collection_payments"("receiving_account_id");

CREATE TABLE IF NOT EXISTS "collection_charge_types" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collection_charge_types_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "collection_charge_types_company_id_code_key"
  ON "collection_charge_types"("company_id", "code");
CREATE INDEX IF NOT EXISTS "collection_charge_types_company_id_is_active_idx"
  ON "collection_charge_types"("company_id", "is_active");

ALTER TABLE "collection_charge_types"
  ADD CONSTRAINT "collection_charge_types_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE IF NOT EXISTS "collection_payment_charges" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "payment_id" UUID NOT NULL,
  "company_id" UUID NOT NULL,
  "charge_type" VARCHAR(40) NOT NULL,
  "description" VARCHAR(200) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "collection_payment_charges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "collection_payment_charges_payment_id_idx"
  ON "collection_payment_charges"("payment_id");
CREATE INDEX IF NOT EXISTS "collection_payment_charges_company_id_idx"
  ON "collection_payment_charges"("company_id");

ALTER TABLE "collection_payment_charges"
  ADD CONSTRAINT "collection_payment_charges_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "collection_payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_payment_charges"
  ADD CONSTRAINT "collection_payment_charges_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

INSERT INTO "collection_receiving_accounts" ("company_id", "code", "name", "account_kind", "accepted_methods", "requires_account")
SELECT company."id", seed.code, seed.name, seed.account_kind, seed.accepted_methods::jsonb, true
FROM "companies" AS company
CROSS JOIN (
  VALUES
    ('CASH_BOX', 'Caja principal', 'CASH_BOX', '["CASH"]'),
    ('BANK', 'Cuenta bancaria', 'BANK', '["TRANSFER","DEPOSIT","CARD"]'),
    ('YAPE', 'Yape', 'YAPE', '["YAPE"]'),
    ('PLIN', 'Plin', 'PLIN', '["PLIN"]'),
    ('OTHER', 'Otro canal', 'OTHER', '["OTHER","CASH","TRANSFER","DEPOSIT","YAPE","PLIN","CARD"]')
) AS seed(code, name, account_kind, accepted_methods)
ON CONFLICT ("company_id", "code") DO NOTHING;

INSERT INTO "collection_charge_types" ("company_id", "code", "name")
SELECT company."id", seed.code, seed.name
FROM "companies" AS company
CROSS JOIN (
  VALUES
    ('INSTALLATION', 'Instalación'),
    ('MATERIALS', 'Materiales'),
    ('EQUIPMENT', 'Equipo'),
    ('TECH_VISIT', 'Visita técnica'),
    ('REPLACEMENT', 'Reposición'),
    ('ACCESSORIES', 'Accesorios'),
    ('OTHER', 'Otro concepto')
) AS seed(code, name)
ON CONFLICT ("company_id", "code") DO NOTHING;
