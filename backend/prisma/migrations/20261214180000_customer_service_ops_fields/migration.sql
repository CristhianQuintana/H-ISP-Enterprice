-- Campos operativos del alta de cliente (Excel doméstico/corporativo).
ALTER TABLE "customer_services"
  ADD COLUMN IF NOT EXISTS "technician_name" VARCHAR(150),
  ADD COLUMN IF NOT EXISTS "iptv_note" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "equipment_pickup_status" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "validity_amount" INTEGER,
  ADD COLUMN IF NOT EXISTS "validity_unit" VARCHAR(10);
