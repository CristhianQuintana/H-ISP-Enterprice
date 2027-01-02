-- Ciclos mensuales de recordatorios y repetición automática.
ALTER TABLE "customer_reminder_rules"
  ADD COLUMN "repeat_monthly" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "customer_reminder_dispatches"
  ADD COLUMN "cycle_key" VARCHAR(7);

UPDATE "customer_reminder_dispatches"
SET "cycle_key" = to_char("event_date", 'YYYY-MM')
WHERE "cycle_key" IS NULL;

CREATE INDEX "customer_reminder_dispatches_rule_id_cycle_key_idx"
  ON "customer_reminder_dispatches"("rule_id", "cycle_key");
