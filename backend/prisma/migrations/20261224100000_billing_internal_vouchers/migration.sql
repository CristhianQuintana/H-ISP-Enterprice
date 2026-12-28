-- Registro interno de facturas y boletas: tipo de cambio, estados, unidad libre y adjuntos privados.

ALTER TABLE "billing_documents"
  ADD COLUMN IF NOT EXISTS "exchange_rate_date" DATE,
  ADD COLUMN IF NOT EXISTS "subtotal_pen" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "tax_amount_pen" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "total_pen" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "status_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "status_changed_by_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "status_changed_at" TIMESTAMPTZ(6);

ALTER TABLE "billing_document_lines"
  ALTER COLUMN "unit_code" TYPE VARCHAR(40);

ALTER TABLE "received_billing_document_lines"
  ALTER COLUMN "unit_code" TYPE VARCHAR(40);

CREATE TABLE IF NOT EXISTS "billing_document_attachments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "document_id" UUID NOT NULL,
  "company_id" UUID NOT NULL,
  "original_name" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(400) NOT NULL,
  "extension" VARCHAR(10) NOT NULL,
  "mime_type" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "is_current" BOOLEAN NOT NULL DEFAULT true,
  "uploaded_by_user_id" UUID NOT NULL,
  "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "replaced_at" TIMESTAMPTZ(6),
  CONSTRAINT "billing_document_attachments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "billing_document_attachments_document_idx"
  ON "billing_document_attachments"("document_id", "is_current");

ALTER TABLE "billing_documents"
  ADD CONSTRAINT "billing_documents_status_changed_by_fkey"
  FOREIGN KEY ("status_changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "billing_document_attachments"
  ADD CONSTRAINT "billing_document_attachments_document_fkey"
  FOREIGN KEY ("document_id") REFERENCES "billing_documents"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

ALTER TABLE "billing_document_attachments"
  ADD CONSTRAINT "billing_document_attachments_company_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "billing_document_attachments"
  ADD CONSTRAINT "billing_document_attachments_uploaded_by_fkey"
  FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
