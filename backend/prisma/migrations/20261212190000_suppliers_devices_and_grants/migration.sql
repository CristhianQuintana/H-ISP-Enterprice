ALTER TABLE "customers"
  ADD COLUMN "housing_image_path" TEXT,
  ADD COLUMN "housing_image_file_name" VARCHAR(255),
  ADD COLUMN "housing_image_mime_type" VARCHAR(100),
  ADD COLUMN "housing_image_size_bytes" BIGINT,
  ADD COLUMN "housing_image_updated_at" TIMESTAMPTZ(6);

ALTER TABLE "suppliers" ADD COLUMN "trade_name" VARCHAR(200);

ALTER TABLE "supplier_services"
  ADD COLUMN "service_type" VARCHAR(80),
  ADD COLUMN "capacity" VARCHAR(80),
  ADD COLUMN "contract_number" VARCHAR(60),
  ADD COLUMN "contract_date" DATE,
  ADD COLUMN "installation_amount" DECIMAL(12,2),
  ADD COLUMN "installation_currency" VARCHAR(3),
  ADD COLUMN "client_label" VARCHAR(200),
  ADD COLUMN "service_address" TEXT,
  ADD COLUMN "assigned_cidr" VARCHAR(80),
  ADD COLUMN "lan_address" VARCHAR(80),
  ADD COLUMN "gateway" VARCHAR(80),
  ADD COLUMN "dns_primary" VARCHAR(80),
  ADD COLUMN "dns_secondary" VARCHAR(80),
  ADD COLUMN "address_pool" VARCHAR(120),
  ADD COLUMN "vlan" VARCHAR(20),
  ADD COLUMN "service_identifier" VARCHAR(80),
  ADD COLUMN "technical_notes" TEXT;

CREATE TABLE "supplier_contacts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "supplier_id" UUID NOT NULL,
  "level" INTEGER NOT NULL DEFAULT 1,
  "name" VARCHAR(150) NOT NULL,
  "phone" VARCHAR(30),
  "email" VARCHAR(254),
  "channel" VARCHAR(40),
  "schedule" VARCHAR(120),
  "notes" TEXT,
  CONSTRAINT "supplier_contacts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "supplier_contacts_supplier_idx" ON "supplier_contacts"("supplier_id", "level");
ALTER TABLE "supplier_contacts" ADD CONSTRAINT "supplier_contacts_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "supplier_bank_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "supplier_id" UUID NOT NULL,
  "bank_name" VARCHAR(120) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "account_type" VARCHAR(40) NOT NULL,
  "account_cipher" TEXT NOT NULL,
  "account_last4" VARCHAR(4) NOT NULL,
  "cci_cipher" TEXT,
  "cci_last4" VARCHAR(4),
  "holder_name" VARCHAR(200) NOT NULL,
  "payment_reference" VARCHAR(120),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_bank_accounts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "supplier_bank_accounts_supplier_idx" ON "supplier_bank_accounts"("supplier_id");
ALTER TABLE "supplier_bank_accounts" ADD CONSTRAINT "supplier_bank_accounts_supplier_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "user_permission_grants" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "company_id" UUID,
  "permission_code" VARCHAR(80) NOT NULL,
  "granted_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_permission_grants_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "user_permission_grants_user_idx" ON "user_permission_grants"("user_id");
ALTER TABLE "user_permission_grants" ADD CONSTRAINT "user_permission_grants_user_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

CREATE TABLE "enrolled_devices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "install_id" VARCHAR(80) NOT NULL,
  "platform" VARCHAR(20) NOT NULL,
  "model" VARCHAR(80),
  "app_version" VARCHAR(40),
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMPTZ(6),
  "revoked_by_user_id" UUID,
  CONSTRAINT "enrolled_devices_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "enrolled_devices_user_idx" ON "enrolled_devices"("user_id", "status");
ALTER TABLE "enrolled_devices" ADD CONSTRAINT "enrolled_devices_user_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "enrolled_devices" ADD CONSTRAINT "enrolled_devices_revoked_by_fkey" FOREIGN KEY ("revoked_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
