-- Amplía el catálogo interno existente sin duplicar tablas ni alterar contrataciones históricas.
ALTER TABLE "service_types"
  ADD COLUMN "category" VARCHAR(80),
  ADD COLUMN "created_by_user_id" UUID,
  ADD COLUMN "updated_by_user_id" UUID,
  ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

ALTER TABLE "service_plans"
  ADD COLUMN "segment" VARCHAR(20),
  ADD COLUMN "technology" VARCHAR(80),
  ADD COLUMN "billing_period" VARCHAR(20),
  ADD COLUMN "created_by_user_id" UUID,
  ADD COLUMN "updated_by_user_id" UUID,
  ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

CREATE INDEX "service_types_company_id_deleted_at_idx" ON "service_types"("company_id", "deleted_at");
CREATE INDEX "service_plans_service_type_id_idx" ON "service_plans"("service_type_id");
CREATE INDEX "service_plans_company_id_deleted_at_idx" ON "service_plans"("company_id", "deleted_at");

UPDATE "service_types"
SET "category" = 'Otros'
WHERE "category" IS NULL;

UPDATE "service_plans"
SET "billing_period" = 'MONTHLY'
WHERE "billing_period" IS NULL;
