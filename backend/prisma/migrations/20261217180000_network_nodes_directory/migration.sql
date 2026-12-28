-- Amplía network_nodes para directorio/ficha/registro y tablas de media e historial.

ALTER TABLE "network_nodes"
  ADD COLUMN IF NOT EXISTS "node_type" VARCHAR(40) NOT NULL DEFAULT 'DISTRIBUTION',
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "department" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "province" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "district" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "location_reference" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "location_updated_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "landlord_kind" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "customer_id" UUID,
  ADD COLUMN IF NOT EXISTS "landlord_document_type" VARCHAR(10),
  ADD COLUMN IF NOT EXISTS "landlord_document_number" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "landlord_phone" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "landlord_email" VARCHAR(254),
  ADD COLUMN IF NOT EXISTS "property_condition" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "payment_modality" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "amount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "currency" VARCHAR(3),
  ADD COLUMN IF NOT EXISTS "periodicity" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "covered_concepts" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "agreement_started_on" DATE,
  ADD COLUMN IF NOT EXISTS "agreement_ended_on" DATE,
  ADD COLUMN IF NOT EXISTS "agreement_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "primary_photo_path" TEXT,
  ADD COLUMN IF NOT EXISTS "primary_photo_file_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "primary_photo_mime_type" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "primary_photo_size_bytes" BIGINT;

UPDATE "network_nodes"
SET "operational_status" = COALESCE("operational_status", 'ACTIVE')
WHERE "operational_status" IS NULL OR "operational_status" = '';

ALTER TABLE "network_nodes"
  ALTER COLUMN "operational_status" SET DEFAULT 'ACTIVE',
  ALTER COLUMN "operational_status" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "network_nodes_company_id_node_type_idx" ON "network_nodes"("company_id", "node_type");
CREATE INDEX IF NOT EXISTS "network_nodes_customer_id_idx" ON "network_nodes"("customer_id");

DO $$ BEGIN
  ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_customer_id_fkey"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "network_node_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "network_node_id" UUID NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "file_path" TEXT NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "network_node_media_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "network_node_media_network_node_id_kind_sort_order_idx"
  ON "network_node_media"("network_node_id", "kind", "sort_order");

DO $$ BEGIN
  ALTER TABLE "network_node_media" ADD CONSTRAINT "network_node_media_network_node_id_fkey"
    FOREIGN KEY ("network_node_id") REFERENCES "network_nodes"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "network_node_media" ADD CONSTRAINT "network_node_media_uploaded_by_user_id_fkey"
    FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "network_node_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "network_node_id" UUID NOT NULL,
    "previous_status" VARCHAR(40),
    "next_status" VARCHAR(40) NOT NULL,
    "reason" TEXT,
    "changed_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "network_node_status_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "network_node_status_history_network_node_id_created_at_idx"
  ON "network_node_status_history"("network_node_id", "created_at");

DO $$ BEGIN
  ALTER TABLE "network_node_status_history" ADD CONSTRAINT "network_node_status_history_network_node_id_fkey"
    FOREIGN KEY ("network_node_id") REFERENCES "network_nodes"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "network_node_status_history" ADD CONSTRAINT "network_node_status_history_changed_by_user_id_fkey"
    FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
