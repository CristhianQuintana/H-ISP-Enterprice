-- Configuración por servicio: origen de catálogo y fecha de cobro.
-- No altera obligaciones, pagos ni servicios históricos; los existentes quedan en modo automático y origen de catálogo.
ALTER TABLE "customer_services"
  ADD COLUMN "catalog_origin" VARCHAR(20) NOT NULL DEFAULT 'CATALOG',
  ADD COLUMN "custom_description" TEXT,
  ADD COLUMN "billing_date_mode" VARCHAR(20) NOT NULL DEFAULT 'AUTOMATIC',
  ADD COLUMN "billing_date" DATE;

UPDATE "service_types"
SET "is_active" = false
WHERE "deleted_at" IS NULL
  AND (
    lower("name") LIKE '%chip%celular%'
    OR lower("name") = 'chip - celular'
  );
