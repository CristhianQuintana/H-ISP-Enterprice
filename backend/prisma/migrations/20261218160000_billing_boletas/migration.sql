ALTER TABLE "billing_documents"
  ADD COLUMN IF NOT EXISTS "tax_exempt" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "tax_unaffected" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "operation_type" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "payment_form" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "payment_method" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "payment_term" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "payment_reference" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "party_document_type" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "party_document_number" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "party_name" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "party_email" VARCHAR(254),
  ADD COLUMN IF NOT EXISTS "party_phone" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "party_address" TEXT;

ALTER TABLE "billing_document_lines"
  ADD COLUMN IF NOT EXISTS "unit_code" VARCHAR(10),
  ADD COLUMN IF NOT EXISTS "tax_affectation" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "received_billing_documents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "document_type" VARCHAR(40) NOT NULL DEFAULT 'SALES_RECEIPT',
  "series" VARCHAR(20) NOT NULL,
  "number" VARCHAR(20) NOT NULL,
  "full_number" VARCHAR(40) NOT NULL,
  "status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
  "currency" VARCHAR(3) NOT NULL,
  "subtotal" DECIMAL(14,2) NOT NULL,
  "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_exempt" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_unaffected" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(14,2) NOT NULL,
  "received_on" DATE NOT NULL,
  "issued_on" DATE,
  "due_on" DATE,
  "concept_summary" VARCHAR(240),
  "observations" TEXT,
  "operation_type" VARCHAR(40),
  "payment_form" VARCHAR(20),
  "payment_method" VARCHAR(40),
  "payment_term" VARCHAR(80),
  "payment_reference" VARCHAR(120),
  "party_document_type" VARCHAR(20),
  "party_document_number" VARCHAR(30),
  "party_name" VARCHAR(200),
  "party_email" VARCHAR(254),
  "party_phone" VARCHAR(30),
  "party_address" TEXT,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "received_billing_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "received_billing_documents_unique"
  ON "received_billing_documents"("company_id", "supplier_id", "document_type", "series", "number");
CREATE INDEX IF NOT EXISTS "received_billing_documents_company_idx"
  ON "received_billing_documents"("company_id", "status", "received_on");
CREATE INDEX IF NOT EXISTS "received_billing_documents_supplier_idx"
  ON "received_billing_documents"("supplier_id", "received_on");

ALTER TABLE "received_billing_documents"
  ADD CONSTRAINT "received_billing_documents_company_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "received_billing_documents"
  ADD CONSTRAINT "received_billing_documents_supplier_fkey"
  FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE IF NOT EXISTS "received_billing_document_lines" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "document_id" UUID NOT NULL,
  "description" VARCHAR(240) NOT NULL,
  "unit_code" VARCHAR(10),
  "quantity" DECIMAL(12,2) NOT NULL,
  "unit_price" DECIMAL(12,2) NOT NULL,
  "tax_affectation" VARCHAR(20),
  "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "amount" DECIMAL(14,2) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "received_billing_document_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "received_billing_document_lines_doc_idx"
  ON "received_billing_document_lines"("document_id", "sort_order");

ALTER TABLE "received_billing_document_lines"
  ADD CONSTRAINT "received_billing_document_lines_doc_fkey"
  FOREIGN KEY ("document_id") REFERENCES "received_billing_documents"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
