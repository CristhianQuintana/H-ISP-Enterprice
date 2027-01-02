-- Cada confirmación de alerta abre una ejecución nueva y conserva el historial anterior.
ALTER TABLE "customer_reminder_rules"
  ADD COLUMN "send_generation" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "customer_reminder_dispatches"
  ADD COLUMN "send_generation" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "customer_reminder_dispatches_rule_id_send_generation_idx"
  ON "customer_reminder_dispatches"("rule_id", "send_generation");
