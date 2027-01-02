-- Alertas puntuales y recordatorios con plantillas por momento.
-- Conserva reglas, momentos y envíos existentes.
ALTER TABLE "customer_reminder_rules"
  ADD COLUMN "kind" VARCHAR(20) NOT NULL DEFAULT 'REMINDER',
  ADD COLUMN "template_before" TEXT,
  ADD COLUMN "template_same_day" TEXT,
  ADD COLUMN "template_after" TEXT,
  ADD COLUMN "date_source" VARCHAR(40),
  ADD COLUMN "custom_event_name" VARCHAR(120),
  ADD COLUMN "custom_event_description" VARCHAR(240),
  ADD COLUMN "scheduled_at" TIMESTAMPTZ(6),
  ADD COLUMN "last_run_at" TIMESTAMPTZ(6),
  ADD COLUMN "sent_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "failed_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "skipped_count" INTEGER NOT NULL DEFAULT 0;

UPDATE "customer_reminder_rules"
SET
  "template_before" = "message_body",
  "template_same_day" = "message_body",
  "template_after" = "message_body"
WHERE "template_before" IS NULL;

ALTER TABLE "customer_reminder_moments"
  ADD COLUMN "template_context" VARCHAR(10) NOT NULL DEFAULT 'BEFORE';

UPDATE "customer_reminder_moments"
SET "template_context" = CASE
  WHEN "direction" = 'SAME' THEN 'SAME'
  WHEN "direction" = 'AFTER' THEN 'AFTER'
  ELSE 'BEFORE'
END;

ALTER TABLE "customer_reminder_dispatches"
  ADD COLUMN "service_id" UUID,
  ADD COLUMN "rendered_body" TEXT,
  ADD COLUMN "recipient_phone" VARCHAR(20);

CREATE INDEX "customer_reminder_rules_company_id_kind_status_idx"
  ON "customer_reminder_rules"("company_id", "kind", "status");

ALTER TABLE "customer_reminder_dispatches"
  ADD CONSTRAINT "customer_reminder_dispatches_service_id_fkey"
  FOREIGN KEY ("service_id") REFERENCES "customer_services"("id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX "customer_reminder_dispatches_service_id_idx"
  ON "customer_reminder_dispatches"("service_id");
