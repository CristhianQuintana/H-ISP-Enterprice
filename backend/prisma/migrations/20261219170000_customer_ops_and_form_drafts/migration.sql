-- Relación de servicio con técnico y nodo, IPTV condicional y borradores de formulario.
ALTER TABLE "customer_services"
  ADD COLUMN IF NOT EXISTS "technician_employee_id" UUID,
  ADD COLUMN IF NOT EXISTS "node_id" UUID,
  ADD COLUMN IF NOT EXISTS "iptv_enabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "customer_services"
  ALTER COLUMN "iptv_note" TYPE VARCHAR(500);

UPDATE "customer_services"
SET "iptv_enabled" = true
WHERE "iptv_note" IS NOT NULL AND btrim("iptv_note") <> '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_services_technician_employee_id_fkey'
  ) THEN
    ALTER TABLE "customer_services"
      ADD CONSTRAINT "customer_services_technician_employee_id_fkey"
      FOREIGN KEY ("technician_employee_id") REFERENCES "employees"("id")
      ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customer_services_node_id_fkey'
  ) THEN
    ALTER TABLE "customer_services"
      ADD CONSTRAINT "customer_services_node_id_fkey"
      FOREIGN KEY ("node_id") REFERENCES "network_nodes"("id")
      ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "customer_services_technician_employee_id_idx"
  ON "customer_services"("technician_employee_id");
CREATE INDEX IF NOT EXISTS "customer_services_node_id_idx"
  ON "customer_services"("node_id");

CREATE TABLE IF NOT EXISTS "user_form_drafts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "form_key" VARCHAR(40) NOT NULL,
  "step" INTEGER NOT NULL DEFAULT 0,
  "payload" JSONB NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_form_drafts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_form_drafts_user_id_form_key_key"
  ON "user_form_drafts"("user_id", "form_key");
CREATE INDEX IF NOT EXISTS "user_form_drafts_user_id_status_idx"
  ON "user_form_drafts"("user_id", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_form_drafts_user_id_fkey'
  ) THEN
    ALTER TABLE "user_form_drafts"
      ADD CONSTRAINT "user_form_drafts_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE RESTRICT;
  END IF;
END $$;
