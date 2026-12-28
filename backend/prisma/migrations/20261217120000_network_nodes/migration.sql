-- Nodos de infraestructura de red (monitoreo geográfico y ficha resumida).

CREATE TABLE "network_nodes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "zone_label" VARCHAR(160),
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "marker_color" VARCHAR(7) NOT NULL,
    "operational_status" VARCHAR(40),
    "landlord_name" VARCHAR(200),
    "agreement_condition" TEXT,
    "covered_service" TEXT,
    "economic_condition" TEXT,
    "payment_summary" VARCHAR(200),
    "address" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID NOT NULL,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "network_nodes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "network_nodes_company_id_code_key" ON "network_nodes"("company_id", "code");
CREATE INDEX "network_nodes_company_id_deleted_at_name_idx" ON "network_nodes"("company_id", "deleted_at", "name");
CREATE INDEX "network_nodes_company_id_operational_status_idx" ON "network_nodes"("company_id", "operational_status");

ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_latitude_range_chk" CHECK ("latitude" IS NULL OR ("latitude" >= -90 AND "latitude" <= 90));
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_longitude_range_chk" CHECK ("longitude" IS NULL OR ("longitude" >= -180 AND "longitude" <= 180));
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_coords_pair_chk" CHECK (
  ("latitude" IS NULL AND "longitude" IS NULL) OR ("latitude" IS NOT NULL AND "longitude" IS NOT NULL)
);
ALTER TABLE "network_nodes" ADD CONSTRAINT "network_nodes_marker_color_chk" CHECK ("marker_color" ~ '^#[0-9A-Fa-f]{6}$');
