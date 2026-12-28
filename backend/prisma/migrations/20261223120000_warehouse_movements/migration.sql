-- Documentos de movimientos de almacén, detalle, responsables y vínculo con el kardex.

ALTER TABLE "inventory_movements" ADD COLUMN "document_id" UUID;
ALTER TABLE "inventory_movements" ADD COLUMN "document_item_id" UUID;

CREATE TABLE "warehouse_movements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "movement_type" VARCHAR(10) NOT NULL,
    "movement_at" TIMESTAMPTZ(6) NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "origin" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(40),
    "destination" VARCHAR(80),
    "destination_detail" VARCHAR(200),
    "reference" VARCHAR(120),
    "notes" TEXT,
    "requires_return" BOOLEAN NOT NULL DEFAULT false,
    "expected_return_at" DATE,
    "return_status" VARCHAR(20) NOT NULL DEFAULT 'NONE',
    "source_movement_id" UUID,
    "status" VARCHAR(20) NOT NULL,
    "registered_by_user_id" UUID NOT NULL,
    "confirmed_by_user_id" UUID,
    "confirmed_at" TIMESTAMPTZ(6),
    "voided_by_user_id" UUID,
    "voided_at" TIMESTAMPTZ(6),
    "idempotency_key" VARCHAR(80),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouse_movements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_movement_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "movement_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "sku_snapshot" VARCHAR(50) NOT NULL,
    "product_name_snapshot" VARCHAR(200) NOT NULL,
    "brand_snapshot" VARCHAR(120),
    "model_snapshot" VARCHAR(120),
    "serial_number" VARCHAR(80),
    "qr_code" VARCHAR(80),
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_symbol" VARCHAR(20) NOT NULL,
    "condition" VARCHAR(20),
    "source_item_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouse_movement_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_movement_responsibles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "movement_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,

    CONSTRAINT "warehouse_movement_responsibles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "warehouse_movements_company_id_code_key" ON "warehouse_movements"("company_id", "code");
CREATE UNIQUE INDEX "warehouse_movements_company_id_idempotency_key_key" ON "warehouse_movements"("company_id", "idempotency_key");
CREATE INDEX "warehouse_movements_company_id_movement_at_idx" ON "warehouse_movements"("company_id", "movement_at");
CREATE INDEX "warehouse_movements_company_id_movement_type_status_idx" ON "warehouse_movements"("company_id", "movement_type", "status");
CREATE INDEX "warehouse_movements_warehouse_id_movement_at_idx" ON "warehouse_movements"("warehouse_id", "movement_at");
CREATE INDEX "warehouse_movements_source_movement_id_idx" ON "warehouse_movements"("source_movement_id");
CREATE INDEX "warehouse_movement_items_movement_id_idx" ON "warehouse_movement_items"("movement_id");
CREATE INDEX "warehouse_movement_items_product_id_idx" ON "warehouse_movement_items"("product_id");
CREATE INDEX "warehouse_movement_items_source_item_id_idx" ON "warehouse_movement_items"("source_item_id");
CREATE UNIQUE INDEX "warehouse_movement_responsibles_movement_id_employee_id_key" ON "warehouse_movement_responsibles"("movement_id", "employee_id");
CREATE INDEX "warehouse_movement_responsibles_employee_id_idx" ON "warehouse_movement_responsibles"("employee_id");
CREATE INDEX "inventory_movements_document_id_idx" ON "inventory_movements"("document_id");

ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_source_movement_id_fkey" FOREIGN KEY ("source_movement_id") REFERENCES "warehouse_movements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_registered_by_user_id_fkey" FOREIGN KEY ("registered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_confirmed_by_user_id_fkey" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_voided_by_user_id_fkey" FOREIGN KEY ("voided_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movement_items" ADD CONSTRAINT "warehouse_movement_items_movement_id_fkey" FOREIGN KEY ("movement_id") REFERENCES "warehouse_movements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movement_items" ADD CONSTRAINT "warehouse_movement_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movement_items" ADD CONSTRAINT "warehouse_movement_items_source_item_id_fkey" FOREIGN KEY ("source_item_id") REFERENCES "warehouse_movement_items"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movement_responsibles" ADD CONSTRAINT "warehouse_movement_responsibles_movement_id_fkey" FOREIGN KEY ("movement_id") REFERENCES "warehouse_movements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "warehouse_movement_responsibles" ADD CONSTRAINT "warehouse_movement_responsibles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "warehouse_movements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_document_item_id_fkey" FOREIGN KEY ("document_item_id") REFERENCES "warehouse_movement_items"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Conserva el historial de kardex como documentos de una línea.
INSERT INTO "warehouse_movements" (
    "id", "company_id", "code", "movement_type", "movement_at", "warehouse_id", "origin",
    "reason", "notes", "requires_return", "return_status", "status",
    "registered_by_user_id", "confirmed_at", "created_at", "updated_at"
)
SELECT
    gen_random_uuid(),
    m."company_id",
    LEFT(m."movement_code", 40),
    CASE
        WHEN m."movement_type" IN ('EXIT', 'WRITE_OFF', 'TRANSFER') THEN 'OUT'
        WHEN m."movement_type" = 'ADJUSTMENT' AND m."adjustment_sign" = -1 THEN 'OUT'
        ELSE 'IN'
    END,
    COALESCE(m."confirmed_at", m."created_at"),
    COALESCE(
        CASE
            WHEN m."movement_type" IN ('EXIT', 'WRITE_OFF', 'TRANSFER') OR (m."movement_type" = 'ADJUSTMENT' AND m."adjustment_sign" = -1)
                THEN m."warehouse_origin_id"
            ELSE m."warehouse_destination_id"
        END,
        m."warehouse_origin_id",
        m."warehouse_destination_id"
    ),
    'WEB',
    LEFT(COALESCE(NULLIF(m."reason", ''), m."movement_type"), 40),
    m."observations",
    false,
    'NONE',
    m."status",
    m."registered_by",
    m."confirmed_at",
    m."created_at",
    m."created_at"
FROM "inventory_movements" m
WHERE COALESCE(m."warehouse_origin_id", m."warehouse_destination_id") IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "warehouse_movements" w
      WHERE w."company_id" = m."company_id"
        AND w."code" = LEFT(m."movement_code", 40)
  );

UPDATE "inventory_movements" m
SET "document_id" = w."id"
FROM "warehouse_movements" w
WHERE m."document_id" IS NULL
  AND w."company_id" = m."company_id"
  AND w."code" = LEFT(m."movement_code", 40);

INSERT INTO "warehouse_movement_items" (
    "id", "movement_id", "product_id", "warehouse_id", "sku_snapshot", "product_name_snapshot",
    "brand_snapshot", "model_snapshot", "qr_code", "quantity", "unit_symbol", "condition", "created_at"
)
SELECT
    gen_random_uuid(),
    w."id",
    m."product_id",
    w."warehouse_id",
    p."code",
    p."name",
    b."name",
    p."model",
    p."barcode",
    m."quantity",
    u."symbol",
    m."operational_status",
    m."created_at"
FROM "inventory_movements" m
JOIN "warehouse_movements" w ON w."id" = m."document_id"
JOIN "products" p ON p."id" = m."product_id"
JOIN "units_of_measure" u ON u."id" = p."unit_id"
LEFT JOIN "brands" b ON b."id" = p."brand_id"
WHERE m."document_item_id" IS NULL;

UPDATE "inventory_movements" m
SET "document_item_id" = i."id"
FROM "warehouse_movement_items" i
WHERE m."document_item_id" IS NULL
  AND i."movement_id" = m."document_id"
  AND i."product_id" = m."product_id";
