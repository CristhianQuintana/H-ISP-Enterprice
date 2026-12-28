-- Varios servicios por cliente ya existen. Se agregan vigencia explícita y equipos por servicio.
ALTER TABLE "customer_services"
  ADD COLUMN IF NOT EXISTS "valid_until_manual" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "open_ended_validity" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "requires_equipment" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "customer_service_equipment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "service_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "warehouse_id" UUID,
  "serial_number" VARCHAR(80),
  "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customer_service_equipment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "customer_service_equipment_service_id_status_idx"
  ON "customer_service_equipment"("service_id", "status");
CREATE INDEX IF NOT EXISTS "customer_service_equipment_product_id_status_idx"
  ON "customer_service_equipment"("product_id", "status");
CREATE INDEX IF NOT EXISTS "customer_service_equipment_company_id_idx"
  ON "customer_service_equipment"("company_id");

ALTER TABLE "customer_service_equipment"
  ADD CONSTRAINT "customer_service_equipment_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "customer_service_equipment"
  ADD CONSTRAINT "customer_service_equipment_service_id_fkey"
  FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "customer_service_equipment"
  ADD CONSTRAINT "customer_service_equipment_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "customer_service_equipment"
  ADD CONSTRAINT "customer_service_equipment_warehouse_id_fkey"
  FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
