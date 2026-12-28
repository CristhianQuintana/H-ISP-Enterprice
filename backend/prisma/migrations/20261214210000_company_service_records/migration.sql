-- Registro administrativo de servicios contratados (BD-SERVICIOS).
CREATE TABLE IF NOT EXISTS "company_service_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "document_type" VARCHAR(60) NOT NULL,
  "document_number" VARCHAR(80),
  "model_reference" VARCHAR(200),
  "service_description" TEXT NOT NULL,
  "issue_date" DATE,
  "due_date" DATE,
  "period" VARCHAR(80),
  "amount" DECIMAL(12, 2) NOT NULL,
  "payment_date" DATE,
  "payment_method" VARCHAR(60),
  "observations" TEXT,
  "historical_id" VARCHAR(40),
  "created_by_user_id" UUID NOT NULL,
  "updated_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "company_service_records_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "company_service_records"
  ADD CONSTRAINT "company_service_records_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "company_service_records"
  ADD CONSTRAINT "company_service_records_supplier_id_fkey"
  FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "company_service_records"
  ADD CONSTRAINT "company_service_records_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "company_service_records"
  ADD CONSTRAINT "company_service_records_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX IF NOT EXISTS "company_service_records_company_id_deleted_at_created_at_idx"
  ON "company_service_records"("company_id", "deleted_at", "created_at");

CREATE INDEX IF NOT EXISTS "company_service_records_supplier_id_idx"
  ON "company_service_records"("supplier_id");

CREATE INDEX IF NOT EXISTS "company_service_records_payment_date_idx"
  ON "company_service_records"("payment_date");
