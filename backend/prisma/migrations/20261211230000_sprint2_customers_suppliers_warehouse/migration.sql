CREATE TABLE "customers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "customer_type" VARCHAR(20) NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "display_name" VARCHAR(200) NOT NULL,
  "document_type" VARCHAR(10) NOT NULL,
  "document_number" VARCHAR(20) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "phone" VARCHAR(30),
  "billing_address" TEXT,
  "installation_address" TEXT,
  "zone" VARCHAR(80),
  "district" VARCHAR(80),
  "province" VARCHAR(80),
  "department" VARCHAR(80),
  "latitude" DECIMAL(9,6),
  "longitude" DECIMAL(9,6),
  "notes" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "customers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customers_type_check" CHECK ("customer_type" IN ('DOMESTIC', 'CORPORATE')),
  CONSTRAINT "customers_document_check" CHECK ("document_type" IN ('DNI', 'RUC', 'CE'))
);

CREATE UNIQUE INDEX "customers_company_code_key" ON "customers"("company_id", "code");
CREATE UNIQUE INDEX "customers_company_document_key" ON "customers"("company_id", "document_type", "document_number");
CREATE INDEX "customers_company_type_idx" ON "customers"("company_id", "customer_type", "is_active");
ALTER TABLE "customers" ADD CONSTRAINT "customers_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "customer_contacts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "customer_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "role" VARCHAR(80),
  "email" VARCHAR(254),
  "phone" VARCHAR(30),
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "customer_contacts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "customer_contacts_customer_idx" ON "customer_contacts"("customer_id");
ALTER TABLE "customer_contacts" ADD CONSTRAINT "customer_contacts_customer_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "customer_services" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "service_type" VARCHAR(80),
  "technology" VARCHAR(80),
  "capacity" VARCHAR(40),
  "capacity_unit" VARCHAR(20),
  "plan_name" VARCHAR(80),
  "node_name" VARCHAR(120),
  "distribution_box" VARCHAR(80),
  "agreement" VARCHAR(120),
  "currency" VARCHAR(3),
  "installation_price" DECIMAL(12,2),
  "rent_price" DECIMAL(12,2),
  "contract_document_type" VARCHAR(40),
  "contract_number" VARCHAR(60),
  "contract_date" DATE,
  "service_order_reference" VARCHAR(60),
  "service_order_date" DATE,
  "valid_from" DATE,
  "valid_until" DATE,
  "activated_on" DATE,
  "deactivated_on" DATE,
  "recorded_status" VARCHAR(40),
  "installation_business_days" INTEGER,
  "equipment_delivery_mode" VARCHAR(40),
  "equipment_description" TEXT,
  "equipment_ip" VARCHAR(45),
  "equipment_secret_cipher" TEXT,
  "remittance_reference" VARCHAR(60),
  "record_reference" VARCHAR(60),
  "observations" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customer_services_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customer_services_currency_check" CHECK ("currency" IS NULL OR "currency" IN ('PEN', 'USD')),
  CONSTRAINT "customer_services_prices_check" CHECK (
    ("installation_price" IS NULL OR "installation_price" >= 0) AND
    ("rent_price" IS NULL OR "rent_price" >= 0) AND
    ("installation_business_days" IS NULL OR "installation_business_days" >= 0)
  )
);
CREATE INDEX "customer_services_company_customer_idx" ON "customer_services"("company_id", "customer_id");
ALTER TABLE "customer_services" ADD CONSTRAINT "customer_services_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "customer_services" ADD CONSTRAINT "customer_services_customer_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "service_changes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "service_id" UUID NOT NULL,
  "field" VARCHAR(60) NOT NULL,
  "previous_value" TEXT,
  "next_value" TEXT,
  "changed_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "service_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "service_changes_service_idx" ON "service_changes"("service_id", "created_at");
ALTER TABLE "service_changes" ADD CONSTRAINT "service_changes_service_fkey" FOREIGN KEY ("service_id") REFERENCES "customer_services"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "suppliers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "legal_name" VARCHAR(200) NOT NULL,
  "tax_id" VARCHAR(11),
  "email" VARCHAR(254),
  "phone" VARCHAR(30),
  "address" TEXT,
  "contact_name" VARCHAR(150),
  "notes" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "suppliers_company_code_key" ON "suppliers"("company_id", "code");
CREATE INDEX "suppliers_company_name_idx" ON "suppliers"("company_id", "legal_name");
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "supplier_services" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "currency" VARCHAR(3),
  "amount" DECIMAL(12,2),
  "started_on" DATE,
  "ended_on" DATE,
  "status" VARCHAR(40),
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_services_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_services_amount_check" CHECK ("amount" IS NULL OR "amount" >= 0)
);
CREATE INDEX "supplier_services_company_idx" ON "supplier_services"("company_id", "supplier_id");
ALTER TABLE "supplier_services" ADD CONSTRAINT "supplier_services_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "supplier_services" ADD CONSTRAINT "supplier_services_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "supplier_service_changes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "supplier_service_id" UUID NOT NULL,
  "field" VARCHAR(60) NOT NULL,
  "previous_value" TEXT,
  "next_value" TEXT,
  "changed_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_service_changes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "supplier_service_changes_idx" ON "supplier_service_changes"("supplier_service_id", "created_at");
ALTER TABLE "supplier_service_changes" ADD CONSTRAINT "supplier_service_changes_fkey" FOREIGN KEY ("supplier_service_id") REFERENCES "supplier_services"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "node_rentals" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "supplier_id" UUID NOT NULL,
  "node_name" VARCHAR(160) NOT NULL,
  "address" TEXT,
  "currency" VARCHAR(3),
  "amount" DECIMAL(12,2),
  "started_on" DATE,
  "ended_on" DATE,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "node_rentals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "node_rentals_amount_check" CHECK ("amount" IS NULL OR "amount" >= 0)
);
CREATE INDEX "node_rentals_company_idx" ON "node_rentals"("company_id", "supplier_id");
ALTER TABLE "node_rentals" ADD CONSTRAINT "node_rentals_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "node_rentals" ADD CONSTRAINT "node_rentals_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "product_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "parent_id" UUID,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "product_categories_company_code_key" ON "product_categories"("company_id", "code");
CREATE INDEX "product_categories_parent_idx" ON "product_categories"("company_id", "parent_id");
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "brands" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "brands_company_name_key" ON "brands"("company_id", "name");
ALTER TABLE "brands" ADD CONSTRAINT "brands_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "units_of_measure" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(80) NOT NULL,
  "symbol" VARCHAR(20) NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "units_of_measure_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "units_of_measure_name_key" ON "units_of_measure"("name");
CREATE UNIQUE INDEX "units_of_measure_symbol_key" ON "units_of_measure"("symbol");

INSERT INTO "units_of_measure" ("name", "symbol") VALUES
  ('Unidad', 'UND'),
  ('Metro', 'M'),
  ('Rollo', 'ROL'),
  ('Caja', 'CJ'),
  ('Paquete', 'PQT'),
  ('Kit', 'KIT');

CREATE TABLE "warehouses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "address" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "warehouses_company_code_key" ON "warehouses"("company_id", "code");
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "category_id" UUID NOT NULL,
  "brand_id" UUID,
  "model" VARCHAR(120),
  "unit_id" UUID NOT NULL,
  "barcode" VARCHAR(100),
  "image_path" TEXT,
  "minimum_stock" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "requires_serial" BOOLEAN NOT NULL DEFAULT false,
  "observations" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "products_minimum_stock_check" CHECK ("minimum_stock" >= 0)
);
CREATE UNIQUE INDEX "products_company_code_key" ON "products"("company_id", "code");
CREATE UNIQUE INDEX "products_company_barcode_key" ON "products"("company_id", "barcode");
CREATE INDEX "products_company_name_idx" ON "products"("company_id", "name");
CREATE INDEX "products_category_idx" ON "products"("category_id");
CREATE INDEX "products_brand_idx" ON "products"("brand_id");
ALTER TABLE "products" ADD CONSTRAINT "products_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "products" ADD CONSTRAINT "products_category_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "products" ADD CONSTRAINT "products_brand_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "products" ADD CONSTRAINT "products_unit_fkey" FOREIGN KEY ("unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TABLE "inventory_movements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "movement_code" VARCHAR(50) NOT NULL,
  "movement_type" VARCHAR(30) NOT NULL,
  "product_id" UUID NOT NULL,
  "warehouse_origin_id" UUID,
  "warehouse_destination_id" UUID,
  "technician_id" UUID,
  "quantity" DECIMAL(12,2) NOT NULL,
  "operational_status" VARCHAR(30) NOT NULL,
  "adjustment_sign" INTEGER,
  "reference" VARCHAR(100),
  "reason" TEXT,
  "status" VARCHAR(20) NOT NULL,
  "registered_by" UUID NOT NULL,
  "confirmed_at" TIMESTAMPTZ(6),
  "observations" TEXT,
  "task_id" UUID,
  "device_id" UUID,
  "idempotency_key" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_movements_type_check" CHECK ("movement_type" IN ('ENTRY', 'EXIT', 'RETURN', 'TRANSFER', 'ADJUSTMENT', 'WRITE_OFF')),
  CONSTRAINT "inventory_movements_status_check" CHECK ("status" IN ('DRAFT', 'CONFIRMED', 'VOIDED')),
  CONSTRAINT "inventory_movements_condition_check" CHECK ("operational_status" IN ('NEW', 'USED', 'DAMAGED')),
  CONSTRAINT "inventory_movements_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "inventory_movements_sign_check" CHECK ("adjustment_sign" IS NULL OR "adjustment_sign" IN (-1, 1)),
  CONSTRAINT "inventory_movements_confirmed_check" CHECK ("status" <> 'CONFIRMED' OR "confirmed_at" IS NOT NULL)
);
CREATE UNIQUE INDEX "inventory_movements_company_code_key" ON "inventory_movements"("company_id", "movement_code");
CREATE UNIQUE INDEX "inventory_movements_company_idempotency_key" ON "inventory_movements"("company_id", "idempotency_key");
CREATE INDEX "inventory_movements_product_idx" ON "inventory_movements"("product_id", "created_at");
CREATE INDEX "inventory_movements_origin_idx" ON "inventory_movements"("warehouse_origin_id", "created_at");
CREATE INDEX "inventory_movements_destination_idx" ON "inventory_movements"("warehouse_destination_id", "created_at");
CREATE INDEX "inventory_movements_status_idx" ON "inventory_movements"("status", "movement_type");
CREATE INDEX "inventory_movements_task_idx" ON "inventory_movements"("task_id");
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_company_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_origin_fkey" FOREIGN KEY ("warehouse_origin_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_destination_fkey" FOREIGN KEY ("warehouse_destination_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_technician_fkey" FOREIGN KEY ("technician_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_user_fkey" FOREIGN KEY ("registered_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
