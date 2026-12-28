CREATE TABLE IF NOT EXISTS "document_series" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "document_type" VARCHAR(40) NOT NULL,
    "series" VARCHAR(20) NOT NULL,
    "next_number" INTEGER NOT NULL DEFAULT 1,
    "padding" INTEGER NOT NULL DEFAULT 6,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "document_series_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_concepts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "concept_kind" VARCHAR(40) NOT NULL DEFAULT 'OTHER',
    "currency" VARCHAR(3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "billing_concepts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_concept_prices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "concept_id" UUID NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE,
    "changed_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "billing_concept_prices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "service_id" UUID,
    "document_type" VARCHAR(40) NOT NULL,
    "series" VARCHAR(20) NOT NULL,
    "number" INTEGER NOT NULL,
    "full_number" VARCHAR(40) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
    "delivery_status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "delivery_note" TEXT,
    "delivered_on" DATE,
    "currency" VARCHAR(3) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "exchange_rate" DECIMAL(12,6),
    "period_label" VARCHAR(40),
    "issued_on" DATE,
    "due_on" DATE,
    "previous_debt" DECIMAL(14,2),
    "observations" TEXT,
    "is_tax_document" BOOLEAN NOT NULL DEFAULT false,
    "tax_disclaimer" TEXT,
    "electronic_enabled" BOOLEAN NOT NULL DEFAULT false,
    "electronic_provider" VARCHAR(80),
    "electronic_external_id" VARCHAR(120),
    "electronic_status" VARCHAR(40),
    "electronic_payload" JSONB,
    "idempotency_key" UUID,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "billing_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "billing_document_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "document_id" UUID NOT NULL,
    "concept_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "billing_document_lines_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "collection_obligations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "service_id" UUID,
    "document_id" UUID,
    "period_label" VARCHAR(40),
    "concept_kind" VARCHAR(40) NOT NULL DEFAULT 'OTHER',
    "currency" VARCHAR(3) NOT NULL,
    "original_amount" DECIMAL(14,2) NOT NULL,
    "applied_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "balance_amount" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "issued_on" DATE,
    "due_on" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "collection_obligations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "collection_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "obligation_id" UUID NOT NULL,
    "paid_on" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "method" VARCHAR(40) NOT NULL,
    "application_kind" VARCHAR(40) NOT NULL DEFAULT 'PAYMENT',
    "payer_name" VARCHAR(150),
    "observations" TEXT,
    "idempotency_key" UUID,
    "registered_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "collection_payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "cash_handovers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "handed_over_on" DATE NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "handed_by_label" VARCHAR(150) NOT NULL,
    "approved_by_label" VARCHAR(150),
    "status" VARCHAR(40) NOT NULL DEFAULT 'PENDING',
    "observations" TEXT,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "cash_handovers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "document_series_company_id_document_type_series_key" ON "document_series"("company_id", "document_type", "series");
CREATE UNIQUE INDEX IF NOT EXISTS "billing_concepts_company_id_code_key" ON "billing_concepts"("company_id", "code");
CREATE UNIQUE INDEX IF NOT EXISTS "billing_documents_company_id_document_type_series_number_key" ON "billing_documents"("company_id", "document_type", "series", "number");
CREATE UNIQUE INDEX IF NOT EXISTS "billing_documents_company_id_idempotency_key_key" ON "billing_documents"("company_id", "idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "collection_obligations_document_id_key" ON "collection_obligations"("document_id");
CREATE UNIQUE INDEX IF NOT EXISTS "collection_payments_company_id_idempotency_key_key" ON "collection_payments"("company_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "document_series_company_id_document_type_is_active_idx" ON "document_series"("company_id", "document_type", "is_active");
CREATE INDEX IF NOT EXISTS "billing_concepts_company_id_is_active_idx" ON "billing_concepts"("company_id", "is_active");
CREATE INDEX IF NOT EXISTS "billing_concept_prices_concept_id_valid_from_idx" ON "billing_concept_prices"("concept_id", "valid_from");
CREATE INDEX IF NOT EXISTS "billing_documents_company_id_status_document_type_idx" ON "billing_documents"("company_id", "status", "document_type");
CREATE INDEX IF NOT EXISTS "billing_documents_customer_id_issued_on_idx" ON "billing_documents"("customer_id", "issued_on");
CREATE INDEX IF NOT EXISTS "billing_document_lines_document_id_sort_order_idx" ON "billing_document_lines"("document_id", "sort_order");
CREATE INDEX IF NOT EXISTS "collection_obligations_company_id_status_currency_idx" ON "collection_obligations"("company_id", "status", "currency");
CREATE INDEX IF NOT EXISTS "collection_obligations_customer_id_due_on_idx" ON "collection_obligations"("customer_id", "due_on");
CREATE INDEX IF NOT EXISTS "collection_payments_obligation_id_paid_on_idx" ON "collection_payments"("obligation_id", "paid_on");
CREATE INDEX IF NOT EXISTS "collection_payments_company_id_application_kind_idx" ON "collection_payments"("company_id", "application_kind");
CREATE INDEX IF NOT EXISTS "cash_handovers_company_id_handed_over_on_idx" ON "cash_handovers"("company_id", "handed_over_on");

DO $$ BEGIN
  ALTER TABLE "document_series" ADD CONSTRAINT "document_series_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_concepts" ADD CONSTRAINT "billing_concepts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_concept_prices" ADD CONSTRAINT "billing_concept_prices_concept_id_fkey" FOREIGN KEY ("concept_id") REFERENCES "billing_concepts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_documents" ADD CONSTRAINT "billing_documents_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_documents" ADD CONSTRAINT "billing_documents_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_documents" ADD CONSTRAINT "billing_documents_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "billing_document_lines" ADD CONSTRAINT "billing_document_lines_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "billing_documents"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_obligations" ADD CONSTRAINT "collection_obligations_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_obligations" ADD CONSTRAINT "collection_obligations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_obligations" ADD CONSTRAINT "collection_obligations_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_obligations" ADD CONSTRAINT "collection_obligations_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "billing_documents"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "collection_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "cash_handovers" ADD CONSTRAINT "cash_handovers_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
