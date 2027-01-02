-- Estado comercial explícito: ACTIVE, SUSPENDED, INACTIVE.
ALTER TABLE "customers"
  ADD COLUMN "commercial_status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

UPDATE "customers"
SET "commercial_status" = CASE WHEN "is_active" THEN 'ACTIVE' ELSE 'INACTIVE' END;

CREATE INDEX "customers_company_id_commercial_status_idx"
  ON "customers"("company_id", "commercial_status");

CREATE TABLE "customer_status_changes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "from_status" VARCHAR(20) NOT NULL,
  "to_status" VARCHAR(20) NOT NULL,
  "reason" VARCHAR(500),
  "changed_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "customer_status_changes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_status_changes_customer_id_created_at_idx"
  ON "customer_status_changes"("customer_id", "created_at");

ALTER TABLE "customer_status_changes"
  ADD CONSTRAINT "customer_status_changes_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "customer_status_changes"
  ADD CONSTRAINT "customer_status_changes_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "customer_status_changes"
  ADD CONSTRAINT "customer_status_changes_changed_by_user_id_fkey"
  FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_notification_batches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "whatsapp_session_id" UUID NOT NULL,
  "message_body" TEXT NOT NULL,
  "idempotency_key" VARCHAR(80) NOT NULL,
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "customer_notification_batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_notification_batches_idempotency_key_key"
  ON "customer_notification_batches"("idempotency_key");

CREATE INDEX "customer_notification_batches_company_id_created_at_idx"
  ON "customer_notification_batches"("company_id", "created_at");

ALTER TABLE "customer_notification_batches"
  ADD CONSTRAINT "customer_notification_batches_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "customer_notification_batches"
  ADD CONSTRAINT "customer_notification_batches_whatsapp_session_id_fkey"
  FOREIGN KEY ("whatsapp_session_id") REFERENCES "whatsapp_sessions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "customer_notification_batches"
  ADD CONSTRAINT "customer_notification_batches_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_notification_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "recipient_phone" VARCHAR(20),
  "status" VARCHAR(20) NOT NULL,
  "provider_message_id" TEXT,
  "error_message" TEXT,
  "sent_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "customer_notification_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_notification_items_batch_id_customer_id_key"
  ON "customer_notification_items"("batch_id", "customer_id");

ALTER TABLE "customer_notification_items"
  ADD CONSTRAINT "customer_notification_items_batch_id_fkey"
  FOREIGN KEY ("batch_id") REFERENCES "customer_notification_batches"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "customer_notification_items"
  ADD CONSTRAINT "customer_notification_items_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
