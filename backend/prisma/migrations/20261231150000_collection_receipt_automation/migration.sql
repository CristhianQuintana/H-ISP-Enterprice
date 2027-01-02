-- Configuración y trazabilidad del envío automático de recibos por WhatsApp.

CREATE TABLE "collection_receipt_automations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "trigger_event" VARCHAR(40) NOT NULL DEFAULT 'PAID',
    "attach_receipt" BOOLEAN NOT NULL DEFAULT true,
    "attachment_format" VARCHAR(10) NOT NULL DEFAULT 'PDF',
    "whatsapp_session_id" UUID,
    "message_template" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "collection_receipt_automations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "collection_receipt_automations_company_id_key" ON "collection_receipt_automations"("company_id");

ALTER TABLE "collection_receipt_automations"
  ADD CONSTRAINT "collection_receipt_automations_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_automations"
  ADD CONSTRAINT "collection_receipt_automations_whatsapp_session_id_fkey"
  FOREIGN KEY ("whatsapp_session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_automations"
  ADD CONSTRAINT "collection_receipt_automations_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_automations"
  ADD CONSTRAINT "collection_receipt_automations_updated_by_user_id_fkey"
  FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "collection_receipt_dispatches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "automation_id" UUID NOT NULL,
    "automation_version" INTEGER NOT NULL,
    "obligation_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "whatsapp_session_id" UUID,
    "recipient_phone" VARCHAR(20),
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "attachment_format" VARCHAR(10),
    "attachment_name" VARCHAR(180),
    "message_template" TEXT NOT NULL,
    "rendered_message" TEXT,
    "error_code" VARCHAR(60),
    "error_message" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(6),
    "idempotency_key" VARCHAR(120) NOT NULL,
    "provider_message_id" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "collection_receipt_dispatches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "collection_receipt_dispatches_idempotency_key_key" ON "collection_receipt_dispatches"("idempotency_key");
CREATE INDEX "collection_receipt_dispatches_status_next_attempt_at_idx" ON "collection_receipt_dispatches"("status", "next_attempt_at");
CREATE INDEX "collection_receipt_dispatches_company_id_created_at_idx" ON "collection_receipt_dispatches"("company_id", "created_at");
CREATE INDEX "collection_receipt_dispatches_obligation_id_idx" ON "collection_receipt_dispatches"("obligation_id");

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_automation_id_fkey"
  FOREIGN KEY ("automation_id") REFERENCES "collection_receipt_automations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_obligation_id_fkey"
  FOREIGN KEY ("obligation_id") REFERENCES "collection_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "collection_payments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "collection_receipt_dispatches"
  ADD CONSTRAINT "collection_receipt_dispatches_whatsapp_session_id_fkey"
  FOREIGN KEY ("whatsapp_session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
