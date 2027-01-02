-- La configuración de envío de recibos pasa a ser independiente por empresa y periodo.

ALTER TABLE "collection_receipt_automations"
  ADD COLUMN "period_label" VARCHAR(7);

UPDATE "collection_receipt_automations"
SET "period_label" = '1970-01'
WHERE "period_label" IS NULL;

ALTER TABLE "collection_receipt_automations"
  ALTER COLUMN "period_label" SET NOT NULL;

DROP INDEX IF EXISTS "collection_receipt_automations_company_id_key";

CREATE UNIQUE INDEX "collection_receipt_automations_company_id_period_label_key"
  ON "collection_receipt_automations"("company_id", "period_label");
