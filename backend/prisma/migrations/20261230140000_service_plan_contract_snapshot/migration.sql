-- Conserva la periodicidad contratada y evita nombres duplicados de planes vigentes en un mismo servicio.
ALTER TABLE "customer_services"
  ADD COLUMN IF NOT EXISTS "billing_period" VARCHAR(20);

CREATE UNIQUE INDEX IF NOT EXISTS "service_plans_type_name_alive_uidx"
  ON "service_plans" ("service_type_id", lower("name"))
  WHERE "deleted_at" IS NULL AND "service_type_id" IS NOT NULL;
