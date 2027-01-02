DROP INDEX IF EXISTS "collection_receipt_automations_company_id_period_label_key";

ALTER TABLE "collection_receipt_automations"
  DROP COLUMN IF EXISTS "period_label";

CREATE UNIQUE INDEX "collection_receipt_automations_company_id_key"
  ON "collection_receipt_automations"("company_id");
